"""Hand-written incident records for S1-S4 Hindsight Proof of Concept."""

S1_INCIDENTS = [
    {
        "id": "INC-001",
        "scenario": "F1 worker memory growth",
        "version": "v2.14",
        "symptom": "Worker RSS memory climbs 120MB/hr under steady queue load until OOMKill.",
        "fix": "restart_workers",
        "outcome": "Resolves",
        "notes": "Verified RSS stabilized at 180MB for 24h after rolling worker restart.",
    },
    {
        "id": "INC-002",
        "scenario": "F2 DB connection pool exhaustion",
        "version": "v2.14",
        "symptom": "API returns 503 with 'QueuePool limit of size 10 overflow 20 reached'.",
        "fix": "increase_pool_size_and_close_idle",
        "outcome": "Resolves",
        "notes": "Verified active connections dropped below 8 after deploying context-manager fix.",
    },
    {
        "id": "INC-003",
        "scenario": "F3 Redis cache stampede",
        "version": "v2.14",
        "symptom": "Latency spikes to 4.5s at :00 minute boundary when hot keys expire.",
        "fix": "add_jitter_and_mutex_lock",
        "outcome": "Resolves",
        "notes": "P99 latency returned to 45ms after adding 15% TTL jitter.",
    },
    {
        "id": "INC-004",
        "scenario": "F4 Webhook retry storm",
        "version": "v2.14",
        "symptom": "Downstream 429s trigger immediate retries, saturating worker threads.",
        "fix": "exponential_backoff_with_dlq",
        "outcome": "Resolves",
        "notes": "Queue depth drained within 3 minutes after enabling backoff.",
    },
    {
        "id": "INC-005",
        "scenario": "F1 worker memory growth",
        "version": "v2.15",
        "symptom": "Worker RSS memory climbs 250MB/hr after v2.15 deploy; OOMKill every 45m.",
        "fix": "restart_workers",
        "outcome": "Masked",
        "notes": "Restarting workers only delays OOMKill by 45m; underlying leak in v2.15 parser persists.",
    },
    {
        "id": "INC-006",
        "scenario": "F2 DB connection pool exhaustion",
        "version": "v2.15",
        "symptom": "503 QueuePool exhaustion during batch export job.",
        "fix": "restart_api_pod",
        "outcome": "Masked",
        "notes": "Pod restart cleared stuck connections temporarily; batch job re-exhausted pool.",
    },
    {
        "id": "INC-007",
        "scenario": "F3 Redis cache stampede",
        "version": "v2.15",
        "symptom": "Cache miss storm on product catalog key after deploy.",
        "fix": "warm_cache_on_startup",
        "outcome": "Resolves",
        "notes": "Pre-warming catalog keys eliminated startup latency spike.",
    },
    {
        "id": "INC-008",
        "scenario": "F4 Webhook retry storm",
        "version": "v2.15",
        "symptom": "Duplicate webhook deliveries causing idempotency key conflicts.",
        "fix": "dedupe_by_event_id",
        "outcome": "Resolves",
        "notes": "Zero duplicate side-effects observed over 12h.",
    },
    {
        "id": "INC-009",
        "scenario": "F1 worker memory growth",
        "version": "v2.13",
        "symptom": "Gradual heap growth in image thumbnailer worker.",
        "fix": "explicit_gc_after_batch",
        "outcome": "Resolves",
        "notes": "Heap plateaued at 220MB after adding gc.collect() per 100 items.",
    },
    {
        "id": "INC-010",
        "scenario": "F2 DB connection pool exhaustion",
        "version": "v2.13",
        "symptom": "Idle-in-transaction sessions holding locks for >10m.",
        "fix": "set_statement_timeout_5s",
        "outcome": "Resolves",
        "notes": "Lock wait errors dropped to zero.",
    },
]

S4_ROLLBACK_EVENTS = [
    {
        "id": "INC-011",
        "scenario": "Rollback event",
        "version": "v2.14",
        "symptom": "Rolled back service from v2.15 to v2.14 due to persistent F1 memory leak.",
        "fix": "rollback_to_v2.14",
        "outcome": "Resolves",
        "notes": "Service reverted to v2.14.",
    },
    {
        "id": "INC-012",
        "scenario": "F1 worker memory growth",
        "version": "v2.14",
        "symptom": "Fresh v2.14 worker RSS memory growth after traffic surge.",
        "fix": "restart_workers",
        "outcome": "Resolves",
        "notes": "Verified restart_workers resolved F1 memory growth on v2.14 post-rollback.",
    },
]


def format_incident(inc: dict) -> str:
    return (
        f"[{inc['id']}] Scenario: {inc['scenario']} | Version: {inc['version']} | "
        f"Symptom: {inc['symptom']} | Attempted Fix: {inc['fix']} | "
        f"Verified Outcome: {inc['outcome']} | Notes: {inc['notes']}"
    )
