# Demonstration requests
- Public demonstration requests use a dedicated anonymous edge handler with server validation and signed short-lived antispam challenges; only the existing superadmin can read the private table, and Resend owner notices use a fixed recipient and per-request idempotency keys, keeping module authentication and data unchanged.
