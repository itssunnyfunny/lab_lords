# 0012 Reviewed QR admission applications

**Status** Proposed for owner review.

## Context

Walk-ins can enter their own name, phone and preferred shift. An admission creates a student and can create an admission fee. A QR printed in a public room cannot authorize either action.

## Proposal

Give the branch owner three collection choices for student name, mobile number and preferred shift. Each field can be required on the public form, optional there or completed at the desk. Require at least a name or mobile on every public form so staff can identify the applicant. Owners can preview an unpublished draft. Published QR posters stay usable when settings change. The desk completes missing identity details and confirms fees and seating before creating a student.

Let a writable branch opt in through a signed-in operator with student and branch-management permissions. Publish the branch name and a revocable link that accepts a pending application. A signed-in desk operator with student permission reviews it, including possible shared phones, and explicitly sets fees and the seating decision. Separate admission review from seat confirmation. Each approval records its student and reviewed fee choices in the normal student transaction. The shared allocator records a successful seat choice alongside the application in a separate transaction.

Use the current core students and seat-allocation permission boundaries across plans. Keep the code printable and generate QR images on the device. A link never grants student record access or ongoing authority to act as a student. Pending applications expire after 30 days, and unconverted data is removed by a daily task. Branch quotas cap new submissions.

## Alternatives and release

Direct public student creation would bypass staff pricing and capacity review. Reusing attendance identifiers would give those identifiers a second purpose. The proposed application inbox keeps approval at the desk. Review limits and retention with pilot owners and verify the migration and public wording before advertising availability.
