/** Re-mounts on every navigation, so each CMS page fades in like the website. */
export default function AdminTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
