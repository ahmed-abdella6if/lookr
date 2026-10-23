// Which dashboard shortcuts a visitor sees. Only convenience: every dashboard route and
// query is still authorised by RequireAuth and the database (RLS), not by these links.
// Without Supabase (local demo mode) there are no accounts, so both are shown.
export function dashboardLinks(auth) {
  const demo = !auth?.enabled
  const links = []
  if (demo || auth.isBrandMember) links.push({ to: '/brand-dashboard', key: 'nav.brandDashboard', role: 'brand' })
  if (demo || auth.isAdmin) links.push({ to: '/admin', key: 'nav.adminDashboard', role: 'admin' })
  return links
}
