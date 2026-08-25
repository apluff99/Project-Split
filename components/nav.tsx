import Link from "next/link";
import { getSessionUser } from "@/lib/dal";
import { signOutAction } from "@/lib/actions/session-actions";

const LINKS = [
  { href: "/", label: "Dashboard" },
  { href: "/expenses", label: "Expenses" },
  { href: "/expenses/new", label: "Add expense" },
  { href: "/settle-up", label: "Settle up" },
  { href: "/settings", label: "Settings" },
];

export default async function Nav() {
  const user = await getSessionUser();
  if (!user) return null;

  return (
    <header className="border-b border-black/10 dark:border-white/10">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          Project Split
        </Link>
        <nav className="flex flex-wrap items-center gap-4 text-sm">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="hover:underline">
              {link.label}
            </Link>
          ))}
          <form action={signOutAction}>
            <button type="submit" className="text-zinc-500 hover:underline">
              Sign out
            </button>
          </form>
        </nav>
      </div>
    </header>
  );
}
