import React from "react";

export interface AppShellProps {
  rail?: React.ReactNode;
  top?: React.ReactNode;
  router?: React.ReactNode;
  feed?: React.ReactNode;
  comp?: React.ReactNode;
  vault?: React.ReactNode;
  tabbar?: React.ReactNode;
  vaultCollapsed?: boolean;
}

export const AppShell: React.FC<AppShellProps> = ({
  rail,
  top,
  router,
  feed,
  comp,
  vault,
  tabbar,
  vaultCollapsed = false,
}) => {
  return (
    <div
      className="app"
      data-vault={vaultCollapsed ? "collapsed" : "open"}
    >
      <nav className="rail" aria-label="Navigation">
        {rail || (
          <div style={{ padding: "var(--s-3)", color: "var(--tx-3)", fontSize: "var(--fs-micro)" }}>
            RAIL
          </div>
        )}
      </nav>

      <header className="top surface" role="banner">
        {top || (
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
            <span style={{ fontWeight: 600, letterSpacing: "0.04em" }}>KODA</span>
            <span className="micro">TOPBAR</span>
          </div>
        )}
      </header>

      <section className="router surface" aria-label="Omni-Router">
        {router || (
          <div style={{ padding: "var(--s-4)", color: "var(--tx-3)" }}>
            <span className="micro">ROUTER</span>
          </div>
        )}
      </section>

      <main className="feed" role="main" aria-label="Debate feed">
        <div className="feed__inner">
          {feed || (
            <div style={{ padding: "var(--s-4)", color: "var(--tx-3)" }}>
              <span className="micro">FEED</span>
            </div>
          )}
        </div>
      </main>

      <aside className="vault surface" aria-label="Multi-Account Vault">
        {vault || (
          <div style={{ padding: "var(--s-4)", color: "var(--tx-3)" }}>
            <span className="micro">VAULT</span>
          </div>
        )}
      </aside>

      <form className="comp" aria-label="Composer" onSubmit={(e) => e.preventDefault()}>
        {comp || (
          <div className="surface well" style={{ padding: "var(--s-3)", color: "var(--tx-3)" }}>
            <span className="micro">COMPOSER</span>
          </div>
        )}
      </form>

      <nav className="tabbar" aria-label="Mobile Navigation">
        {tabbar || (
          <div style={{ display: "flex", width: "100%", justifyContent: "space-around", alignItems: "center" }}>
            <span className="tabbar__item" aria-current="page">Feed</span>
            <span className="tabbar__item">Router</span>
            <span className="tabbar__item">Vault</span>
          </div>
        )}
      </nav>
    </div>
  );
};

export default AppShell;
