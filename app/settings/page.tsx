import { requireUser } from "@/lib/dal";
import { listAllowedEmails } from "@/lib/data/allowed-emails";
import { removeAllowedEmailAction } from "@/lib/actions/roster-actions";
import ProfileForm from "@/components/profile-form";
import RosterForm from "@/components/roster-form";

export default async function SettingsPage() {
  const user = await requireUser();
  const allowedEmails = user.isAdmin ? await listAllowedEmails() : [];

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <h2 className="text-sm font-medium text-zinc-500">Your profile</h2>
        <ProfileForm currentName={user.name} />
      </section>

      {user.isAdmin && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium text-zinc-500">Roommate roster</h2>
          <p className="text-xs text-zinc-500">
            Only emails on this list can request a login code.
          </p>
          <RosterForm />
          <ul className="flex flex-col divide-y divide-black/10 text-sm dark:divide-white/10">
            {allowedEmails.map((entry) => (
              <li key={entry.email} className="flex items-center justify-between py-2">
                <span>{entry.email}</span>
                <form
                  action={async () => {
                    "use server";
                    await removeAllowedEmailAction(entry.email);
                  }}
                >
                  <button type="submit" className="text-xs text-red-600 hover:underline">
                    Remove
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
