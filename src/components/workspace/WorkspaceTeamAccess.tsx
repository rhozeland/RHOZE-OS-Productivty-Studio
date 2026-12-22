import { Switch } from "@/components/ui/switch";
import { workspaceInitials } from "@/lib/workspace-projects";
import type { TeamPerson } from "@/lib/workspace-editor";

type Props = {
  ownerName: string;
  team: TeamPerson[];
  loading: boolean;
  /** Only the owner flips the switches. */
  isOwner: boolean;
  busy: boolean;
  onToggle: (person: TeamPerson, on: boolean) => void;
};

/** Who is on the project, and which of them the owner lets edit. */
export function WorkspaceTeamAccess({ ownerName, team, loading, isOwner, busy, onToggle }: Props) {
  return (
    <section aria-label="Team and edit access" className="glass rounded-3xl p-5 md:p-6">
      <h2 className="font-display text-2xl tracking-tight text-foreground">Who can edit</h2>
      <p className="mt-1 max-w-xl text-sm text-muted-foreground">
        {isOwner
          ? "You can always edit. Collaborators and brands can only view until you switch them on."
          : "The owner decides who can edit this project."}
      </p>

      <ul className="mt-4 divide-y divide-border">
        <Row name={ownerName} role="Owner">
          <span className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">Always edits</span>
        </Row>
        {team.map((person) => (
          <Row key={person.userId} name={person.name} role={person.role} avatar={person.avatar}>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{person.fixed ? "Admin, always edits" : person.canEdit ? "Can edit" : "View only"}</span>
              <Switch
                aria-label={`Let ${person.name} edit`}
                checked={person.canEdit}
                disabled={!isOwner || person.fixed || busy}
                onCheckedChange={(on) => onToggle(person, on)}
              />
            </label>
          </Row>
        ))}
      </ul>

      {!loading && team.length === 0 && (
        <p className="mt-4 rounded-2xl bg-muted px-4 py-3 text-sm text-muted-foreground">
          No collaborators or brands are on this project yet. Once someone joins, you can let them edit here.
        </p>
      )}
      {loading && <p className="mt-4 text-sm text-muted-foreground">Loading the team.</p>}
    </section>
  );
}

function Row({ name, role, avatar, children }: { name: string; role: string; avatar?: string | null; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-3">
      {avatar ? (
        <img src={avatar} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="rhoze-gradient grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-medium">{workspaceInitials(name)}</span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{name}</p>
        <p className="text-xs text-muted-foreground">{role}</p>
      </div>
      {children}
    </li>
  );
}
