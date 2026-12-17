import React, { useState } from "react";
import { StableButton } from "./StableButton";
import {
  createVaultExternalMeeting,
  publishVaultEducationalResource,
} from "../lib/api";

type VaultOwnerContextPanelProps = {
  token?: string | null;
  disabled?: boolean;
};

export default function VaultOwnerContextPanel({ token, disabled = false }: VaultOwnerContextPanelProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState("document");
  const [accessMode, setAccessMode] = useState<"free" | "protected">("protected");
  const [resourceUrl, setResourceUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [meetingDate, setMeetingDate] = useState("");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  async function publishResource(event: React.FormEvent) {
    event.preventDefault();
    if (!token || disabled || !title.trim() || busy) return;
    setBusy("resource");
    setNotice("");
    try {
      await publishVaultEducationalResource({
        token,
        metadata: {
          title: title.trim(),
          description: description.trim() || undefined,
          resource_kind: kind,
          access_mode: accessMode,
          external_url: kind === "link" ? resourceUrl.trim() : undefined,
          allow_download: accessMode === "free",
        },
        file: kind === "link" ? null : file,
      });
      setTitle("");
      setDescription("");
      setResourceUrl("");
      setFile(null);
      setNotice("Lesson material published through protected Vault storage.");
    } catch (error: any) {
      setNotice(error?.message || "The lesson material could not be published.");
    } finally {
      setBusy("");
    }
  }

  async function arrangeTeaching(event: React.FormEvent) {
    event.preventDefault();
    if (!token || disabled || !meetingTitle.trim() || !meetingUrl.trim() || busy) return;
    setBusy("meeting");
    setNotice("");
    try {
      await createVaultExternalMeeting({
        token,
        title: meetingTitle.trim(),
        scheduled_at: meetingDate ? new Date(meetingDate).toISOString() : null,
        provider: "external_link",
        provider_url: meetingUrl.trim(),
      });
      setMeetingTitle("");
      setMeetingUrl("");
      setMeetingDate("");
      setNotice("External teaching session recorded through the existing Meeting Pack. GSN does not host native video.");
    } catch (error: any) {
      setNotice(error?.message || "The teaching session could not be arranged.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section data-vault-context-management="true" style={{ marginTop: 14, padding: 16, borderRadius: 20, background: "#F8FBFF", border: "1px solid rgba(11,31,51,0.10)" }}>
      <div style={{ fontWeight: 950, color: "#0B1F33", fontSize: 18 }}>Teach and share supporting material</div>
      <div style={{ marginTop: 6, color: "#51657A", fontSize: 13, lineHeight: 1.45 }}>
        Use one Vault journey for lesson material and external live teaching. Paid material sales remain disabled until separately approved.
      </div>
      {!token ? (
        <div style={{ marginTop: 12, color: "#8A4B08", fontWeight: 800, fontSize: 13 }}>
          Publish the first private offer and create an active access link before attaching contextual material.
        </div>
      ) : (
        <>
          <form onSubmit={(event) => void publishResource(event)} style={{ display: "grid", gap: 8, marginTop: 14 }}>
            <strong style={{ color: "#0B1F33" }}>Attach lesson material</strong>
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Material title" maxLength={180} required style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }} />
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What will learners find here?" maxLength={1000} rows={2} style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1", font: "inherit" }} />
            <select value={kind} onChange={(event) => setKind(event.target.value)} style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }}>
              <option value="document">PDF or document</option>
              <option value="spreadsheet">Spreadsheet</option>
              <option value="template">Template</option>
              <option value="image">Picture or diagram</option>
              <option value="audio">Audio explanation</option>
              <option value="video">Supplementary video</option>
              <option value="link">Research or supplier link</option>
            </select>
            <select value={accessMode} onChange={(event) => setAccessMode(event.target.value as "free" | "protected")} style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }}>
              <option value="protected">Protected for Vault visitors</option>
              <option value="free">Free resource</option>
            </select>
            {kind === "link" ? (
              <input value={resourceUrl} onChange={(event) => setResourceUrl(event.target.value)} placeholder="https://..." type="url" required style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }} />
            ) : (
              <input type="file" required={!file} onChange={(event) => setFile(event.target.files?.[0] || null)} />
            )}
            <StableButton kind="primary" type="submit" stableHeight={44} busy={busy === "resource"} disabled={disabled} debugId="vault-control.context.publish-resource">
              Publish material
            </StableButton>
          </form>
          <form onSubmit={(event) => void arrangeTeaching(event)} style={{ display: "grid", gap: 8, marginTop: 18 }}>
            <strong style={{ color: "#0B1F33" }}>Arrange external live teaching</strong>
            <input value={meetingTitle} onChange={(event) => setMeetingTitle(event.target.value)} placeholder="Session subject" maxLength={140} required style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }} />
            <input value={meetingDate} onChange={(event) => setMeetingDate(event.target.value)} type="datetime-local" style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }} />
            <input value={meetingUrl} onChange={(event) => setMeetingUrl(event.target.value)} placeholder="HTTPS Zoom, Teams or meeting link" type="url" required style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }} />
            <StableButton kind="secondary" type="submit" stableHeight={44} busy={busy === "meeting"} disabled={disabled} debugId="vault-control.context.arrange-meeting">
              Arrange teaching session
            </StableButton>
          </form>
        </>
      )}
      {notice ? <div role="status" style={{ marginTop: 12, color: "#51657A", fontSize: 13, fontWeight: 800 }}>{notice}</div> : null}
    </section>
  );
}
