//! src-tauri/src/sidecar.rs
//! Lifecycle, dynamic port discovery, and process management for the Koda Go daemon sidecar.

use std::env;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

#[cfg(windows)]
use windows_sys::Win32::Foundation::{CloseHandle, HANDLE};
#[cfg(windows)]
use windows_sys::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, SetInformationJobObject,
    JobObjectExtendedLimitInformation, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
    JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
};

#[derive(Clone, Debug)]
pub struct SidecarConfig {
    pub host: String,
    pub port: u16,
    pub data_dir: PathBuf,
    pub allowed_hosts: Vec<String>,
}

pub struct SidecarManager {
    child: Arc<Mutex<Option<Child>>>,
    pub port: u16,
    pub base_url: String,
    pub data_dir: PathBuf,
    #[cfg(windows)]
    job_handle: Option<HANDLE>,
}

// Make SidecarManager safe to send across threads and manage in Tauri state
unsafe impl Send for SidecarManager {}
unsafe impl Sync for SidecarManager {}

// Ensure the sidecar process is terminated on manager drop
impl Drop for SidecarManager {
    fn drop(&mut self) {
        self.stop();
        #[cfg(windows)]
        if let Some(h) = self.job_handle {
            unsafe {
                CloseHandle(h);
            }
        }
    }
}

impl SidecarManager {
    /// Resolves the dedicated desktop application data directory (%LOCALAPPDATA%\Koda\data)
    pub fn resolve_data_dir() -> Result<PathBuf, String> {
        let base = if let Ok(local_app_data) = env::var("LOCALAPPDATA") {
            PathBuf::from(local_app_data).join("Koda").join("data")
        } else if let Ok(user_profile) = env::var("USERPROFILE") {
            PathBuf::from(user_profile).join(".koda-desktop").join("data")
        } else {
            PathBuf::from(".koda-desktop-data")
        };

        fs::create_dir_all(&base).map_err(|e| format!("Failed to create desktop data dir at {:?}: {}", base, e))?;
        Ok(base)
    }

    /// Creates a Windows Job Object configured to terminate child processes when closed
    #[cfg(windows)]
    fn create_job_object() -> Option<HANDLE> {
        unsafe {
            let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
            if job.is_null() {
                return None;
            }

            let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
            info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;

            let res = SetInformationJobObject(
                job,
                JobObjectExtendedLimitInformation,
                &info as *const _ as *const _,
                std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            );

            if res == 0 {
                CloseHandle(job);
                None
            } else {
                Some(job)
            }
        }
    }

    #[cfg(not(windows))]
    fn create_job_object() -> Option<()> {
        None
    }

    /// Locates the compiled sidecar binary in development or bundled application layouts
    pub fn locate_sidecar_binary() -> Result<PathBuf, String> {
        let binary_name = if cfg!(windows) {
            "koda-x86_64-pc-windows-msvc.exe"
        } else {
            "koda"
        };

        // 1. Check relative to current working directory (standard development layout)
        let candidates = [
            PathBuf::from("src-tauri").join("binaries").join(binary_name),
            PathBuf::from("binaries").join(binary_name),
            PathBuf::from("..").join("src-tauri").join("binaries").join(binary_name),
        ];

        for candidate in &candidates {
            if candidate.exists() {
                return Ok(candidate.canonicalize().unwrap_or_else(|_| candidate.clone()));
            }
        }

        // 2. Check next to running executable (production bundled layout)
        if let Ok(exe_path) = env::current_exe() {
            if let Some(exe_dir) = exe_path.parent() {
                let candidate = exe_dir.join(binary_name);
                if candidate.exists() {
                    return Ok(candidate);
                }
            }
        }

        Err(format!(
            "Could not find sidecar binary '{}'. Run scripts/build-sidecar.ps1 to build it.",
            binary_name
        ))
    }

    /// Spawns the Go sidecar on an ephemeral port and waits for the health check to succeed
    pub fn start() -> Result<Self, String> {
        let binary_path = Self::locate_sidecar_binary()?;
        let data_dir = Self::resolve_data_dir()?;

        #[cfg(windows)]
        let job_handle = Self::create_job_object();

        let mut cmd = Command::new(&binary_path);
        cmd.arg("--host").arg("127.0.0.1")
            .arg("--port").arg("0") // Request ephemeral port from OS
            .arg("--data-dir").arg(&data_dir)
            .arg("--allowed-hosts").arg("tauri.localhost,localhost,127.0.0.1")
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        let mut child = cmd.spawn().map_err(|e| format!("Failed to spawn sidecar at {:?}: {}", binary_path, e))?;

        // Assign to Windows Job Object immediately to prevent orphaned processes on crash
        #[cfg(windows)]
        if let Some(job) = job_handle {
            use std::os::windows::io::AsRawHandle;
            unsafe {
                AssignProcessToJobObject(job, child.as_raw_handle() as HANDLE);
            }
        }

        // Read stdout line-by-line until port token is emitted
        let stdout = child.stdout.take().ok_or_else(|| "Failed to capture sidecar stdout".to_string())?;
        let reader = BufReader::new(stdout);

        let mut discovered_port: Option<u16> = None;
        let start_time = Instant::now();
        let timeout = Duration::from_secs(10);

        for line_res in reader.lines() {
            if start_time.elapsed() > timeout {
                break;
            }
            if let Ok(line) = line_res {
                println!("[sidecar] {}", line);
                if line.starts_with("KODA_SIDECAR_PORT=") {
                    let port_str = line.trim_start_matches("KODA_SIDECAR_PORT=").trim();
                    if let Ok(p) = port_str.parse::<u16>() {
                        discovered_port = Some(p);
                        break;
                    }
                }
            }
        }

        let port = discovered_port.ok_or_else(|| {
            let _ = child.kill();
            "Sidecar process did not output KODA_SIDECAR_PORT within timeout".to_string()
        })?;

        let base_url = format!("http://127.0.0.1:{}", port);

        // Perform health check probe
        Self::wait_for_healthy(port, Duration::from_secs(10))?;

        Ok(Self {
            child: Arc::new(Mutex::new(Some(child))),
            port,
            base_url,
            data_dir,
            #[cfg(windows)]
            job_handle,
        })
    }

    /// Polls GET /api/v1/health using standard TcpStream until 200 OK or timeout
    fn wait_for_healthy(port: u16, timeout: Duration) -> Result<(), String> {
        let start = Instant::now();
        let addr = ("127.0.0.1", port);

        while start.elapsed() < timeout {
            if let Ok(mut stream) = TcpStream::connect(addr) {
                let req = "GET /api/v1/health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n";
                if stream.write_all(req.as_bytes()).is_ok() {
                    let mut resp = [0u8; 64];
                    if let Ok(n) = stream.read(&mut resp) {
                        if n >= 12 && &resp[..12] == b"HTTP/1.1 200" {
                            return Ok(());
                        }
                    }
                }
            }
            std::thread::sleep(Duration::from_millis(150));
        }

        Err(format!("Timed out waiting for sidecar health check on port {}", port))
    }

    /// Stops the sidecar gracefully or forces termination
    pub fn stop(&self) {
        if let Ok(mut lock) = self.child.lock() {
            if let Some(mut child) = lock.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}
