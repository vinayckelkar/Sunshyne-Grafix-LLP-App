# Security Specification for Sunshyne Grafix

## 1. Data Invariants
- **Staff Attendance**: A staff member can only record attendance for themselves.
- **Attendance Logs**: Every log must belong to a valid staff member and be part of an attendance record for that day.
- **Jobs**: Only admins can delete jobs. Staff can update status but not sensitive financial or client data (unless authorized).
- **Admin Access**: Users with `isAdmin` privileges have full access to all collections for corrective actions.
- **Verification**: Sensitive actions require email verification.

## 2. The "Dirty Dozen" Payloads (Anti-Tests)

| Payload ID | Target Collection | Malicious Intent |
|------------|-------------------|-------------------|
| D1 | `attendance_logs` | User A trying to punch in for User B by spoofing `staffId`. |
| D2 | `attendance_logs` | User trying to inject a 1MB string into `locationIn`. |
| D3 | `attendance_logs` | User trying to skip `verificationStatus` by manually setting it to 'Verified'. |
| D4 | `attendance_logs` | User trying to update an immutable field like `punchIn`. |
| D5 | `attendance` | User trying to wipe out `totalWorkingHours` manually. |
| D6 | `staff` | Staff member trying to promote themselves to `role: 'admin'`. |
| D7 | `users` | User trying to read another user's private data without being an admin. |
| D8 | `jobs` | User trying to change `totalAmount` on a job they didn't create. |
| D9 | `leaves` | User trying to approve their own leave status. |
| D10 | `transactions` | Non-admin trying to create a 'Payment Received' record. |
| D11 | `attendance_logs` | User trying to create a log with a future `punchIn` timestamp. |
| D12 | `staff` | User trying to inject script into `referenceFace` URL. |

## 3. Test Runner Strategy
We will use a comprehensive rule set that enforces `isValid[Entity]` on every write and uses `affectedKeys()` to lock down state transitions.

### Key Validation Logic:
- `isValidId(id)`: Prevents resource poisoning.
- `isSignedIn()`: Basic auth.
- `isOwner(id)`: Relational ownership.
- `isAdmin()`: Global administrative override.
- `isValidAttendanceLog(data)`: Schema enforcement for sessions.
