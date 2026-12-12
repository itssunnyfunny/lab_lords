const branch = "/branch/pilot";
const org = "/org/org-pilot";
const receipt = "change-pilot?branchId=pilot";

export const reviewPages = {
    "Branch operations": [
        ["Dashboard", branch], ["Students", branch + "/students"], ["Sample student", branch + "/students/student-aarav"],
        ["Seats", branch + "/seats"], ["Allocations", branch + "/allocations"], ["Shifts", branch + "/shifts"],
        ["Attendance", branch + "/attendance"], ["Payments", branch + "/payments"], ["Fees", branch + "/fees"],
        ["Overdue", branch + "/overdue"], ["Follow-ups", branch + "/follow-ups"], ["Renewals", branch + "/renewals"],
        ["Staff", branch + "/staff"], ["Tasks", branch + "/tasks"], ["Analytics", branch + "/analytics"],
        ["Reports", branch + "/reports"], ["AI reports", branch + "/ai/reports"], ["AI messages", branch + "/ai/messages"],
        ["Branch settings", branch + "/settings"], ["Dashboard settings", branch + "/dashboard-settings"],
        ["Branch setup", branch + "/setup"], ["Import students", branch + "/onboarding/import"],
        ["Sample import", branch + "/onboarding/import/session-guided"],
        ["Basic plan overview", branch + "?plan=BASIC&legacy=1"],
    ],
    "Organizations and account": [
        ["Workspace entry", "/app"], ["Choose organization", "/org"], ["Organization", org],
        ["Organization settings", org + "/settings"], ["Organization analytics", org + "/analytics"],
        ["Organization billing", org + "/billing?branchId=pilot"], ["Organization receipt link", org + "/billing/processing/" + receipt],
        ["Account", "/account"], ["Preferences", "/account/preferences"], ["Profile and security", "/account/profile"],
        ["Billing", "/account/billing?organizationId=org-pilot&branchId=pilot"],
        ["Sample billing receipt", "/account/billing/org-pilot/processing/" + receipt],
        ["Onboarding", "/onboarding"], ["Sample invitation", "/invite/invite-pilot"],
        ["Sign in", "/sign-in"], ["Sign up", "/sign-up"],
    ],
    "Public site": [
        ["Home", "/"], ["Features", "/features"], ["Pricing", "/pricing"], ["How it works", "/how-it-works"],
        ["About", "/about"], ["FAQ", "/faq"], ["Contact", "/contact"], ["Support", "/support"],
        ["Library software", "/software/library-management"], ["Hindi", "/hi"], ["Hinglish", "/hinglish"],
        ["Terms", "/terms"], ["Privacy", "/privacy"], ["Cookies", "/cookies"],
        ["Refund policy", "/refund-policy"], ["Shipping and delivery", "/shipping-delivery-policy"],
    ],
};
