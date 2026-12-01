import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AuditLogDto, InviteDto, MemberDto, ProjectAccessDto, type ProjectDto } from "@phrenia/shared";
import { z } from "zod";
import { api, ApiError } from "./api";
import { useAudit, useInvites, useMembers, useProjectAccess } from "./queries";

export default function MembersPage({ project }: { project: ProjectDto }) {
  const qc = useQueryClient();
  const members = useMembers(project.id);
  const invites = useInvites(project.id);
  const access = useProjectAccess(project.id);
  const audit = useAudit(project.id);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"editor" | "viewer">("editor");
  const [transferOpen, setTransferOpen] = useState(false);
  const [error, setError] = useState("");
  const owner = project.role === "owner";

  async function refresh() {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["members", project.id] }),
      qc.invalidateQueries({ queryKey: ["invites", project.id] }),
      qc.invalidateQueries({ queryKey: ["project-access", project.id] }),
      qc.invalidateQueries({ queryKey: ["audit", project.id] }),
    ]);
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api(`/api/v1/projects/${project.id}/invites`, InviteDto, {
        method: "POST", json: { email, role: inviteRole },
      });
      setEmail("");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.title : "Could not send invite");
    }
  }

  async function updateRole(userId: string, role: "editor" | "viewer", version: number) {
    setError("");
    try {
      await api(`/api/v1/projects/${project.id}/members/${userId}`, MemberDto, {
        method: "PATCH", json: { role }, ifMatch: version,
      });
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.title : "Could not change role");
    }
  }

  async function removeMember(userId: string) {
    setError("");
    try {
      await api(`/api/v1/projects/${project.id}/members/${userId}`, z.null(), { method: "DELETE" });
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.title : "Could not remove member");
    }
  }

  async function manageInvite(inviteId: string, action: "resend" | "cancel") {
    setError("");
    try {
      await api(`/api/v1/projects/${project.id}/invites/${inviteId}`, InviteDto, {
        method: "PATCH", json: { action },
      });
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.title : "Could not update invite");
    }
  }

  async function changeAccess(userId: string, allowed: boolean) {
    setError("");
    try {
      await api(`/api/v1/projects/${project.id}/access`, z.object({ projectId: z.string(), userId: z.string(), allowed: z.boolean() }), {
        method: "PUT", json: { userId, allowed },
      });
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.title : "Could not change project access");
    }
  }

  async function transferOwnership(userId: string) {
    setError("");
    try {
      await api(`/api/v1/projects/${project.id}/ownership`, z.object({ ownerId: z.string() }), {
        method: "POST", json: { userId },
      });
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail ?? err.title : "Could not transfer ownership");
    }
  }

  if (members.isPending || invites.isPending || access.isPending || audit.isPending) {
    return <p role="status" className="dim">loading...</p>;
  }
  const memberRows = members.data ?? [];
  const inviteRows = invites.data ?? [];
  const accessRows = access.data ?? [];
  const auditRows = audit.data ?? [];

  return (
    <div className="members-layout">
      <div>
        <div className="members-heading">
          <span className="dim">members</span>
          <span className="small dim">group project workspace · {memberRows.length} people</span>
        </div>
        {error && <p role="alert" className="err">{error}</p>}
        {owner && (
          <form className="box members-invite" onSubmit={sendInvite}>
            <label htmlFor="invite-email" className="small dim">invite someone</label>
            <div className="invite-controls">
              <input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email address" />
              <div className="role-buttons" role="group" aria-label="Role for the invite">
                <button type="button" aria-pressed={inviteRole === "editor"} onClick={() => setInviteRole("editor")}>editor</button>
                <button type="button" aria-pressed={inviteRole === "viewer"} onClick={() => setInviteRole("viewer")}>viewer</button>
              </div>
              <button type="submit">send invite</button>
            </div>
          </form>
        )}

        <div className="member-list">
          {memberRows.map((member) => (
            <div className="member-row" key={member.userId}>
              <div>
                <strong>{member.name}</strong> {member.role === "owner" && <span className="dim">· owner</span>}
                <div className="small dim">{member.email}</div>
              </div>
              {owner && member.role !== "owner" ? (
                <div className="role-buttons" role="group" aria-label={`Role for ${member.name}`}>
                  <button type="button" aria-pressed={member.role === "editor"} onClick={() => updateRole(member.userId, "editor", member.version)}>editor</button>
                  <button type="button" aria-pressed={member.role === "viewer"} onClick={() => updateRole(member.userId, "viewer", member.version)}>viewer</button>
                </div>
              ) : <span className="chip">{member.role}</span>}
              {owner && member.role === "owner"
                ? <button type="button" aria-expanded={transferOpen} onClick={() => setTransferOpen((open) => !open)}>transfer ownership</button>
                : owner && <button type="button" onClick={() => removeMember(member.userId)}>remove</button>}
            </div>
          ))}
        </div>
        {owner && transferOpen && (
          <div className="box pad transfer-picker" role="group" aria-label="Choose new owner">
            {memberRows.filter((member) => member.role !== "owner").map((member) => (
              <button type="button" key={member.userId} onClick={() => void transferOwnership(member.userId)}>
                make {member.name} owner
              </button>
            ))}
            {memberRows.filter((member) => member.role !== "owner").length === 0 && <p className="dim small">invite a member before transferring ownership</p>}
          </div>
        )}

        {owner && inviteRows.length > 0 && (
          <>
            <h2 className="h">pending invites</h2>
            {inviteRows.map((invite) => (
              <div className="member-row" key={invite.id}>
                <div>{invite.email} <span className="dim">· invited as {invite.role}</span></div>
                <span className="warn-text">waiting</span>
                <div className="button-row">
                  <button type="button" onClick={() => manageInvite(invite.id, "resend")}>resend</button>
                  <button type="button" onClick={() => manageInvite(invite.id, "cancel")}>cancel</button>
                </div>
              </div>
            ))}
          </>
        )}

        {owner && (
          <>
            <h2 className="h">project access</h2>
            <div className="box pad">
              {accessRows.map((item) => (
                <div className="access-row" key={item.userId}>
                  <span>{item.name}</span>
                  <label className="small">
                    <input type="checkbox" checked={item.allowed ?? false} disabled={item.role === "owner"} onChange={(e) => changeAccess(item.userId, e.target.checked)} />
                    can open this project
                  </label>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <aside>
        <h2 className="h first">what each role can do</h2>
        <div className="box pad">
          <div className="role-rule"><b>owner</b><br />everything an editor can do<br />invite and remove people, change roles<br />transfer ownership</div>
          <div className="role-rule"><b>editor</b><br />create and edit tasks, subtasks and plans<br />make branches and merge them<br />change status and add evidence</div>
          <div className="role-rule last"><b>viewer</b><br />see timelines, boards and activity<br /><span className="dim">cannot change anything</span></div>
        </div>
        <h2 className="h">recent changes</h2>
        <div className="audit-list">
          {auditRows.map((entry) => (
            <div key={entry.id}>{entry.actorName} {entry.action.replaceAll(".", " ").replaceAll("_", " ")} <span className="dim">· {new Date(entry.createdAt).toLocaleDateString()}</span></div>
          ))}
          {auditRows.length === 0 && <p className="dim small">no changes yet</p>}
        </div>
      </aside>
    </div>
  );
}
