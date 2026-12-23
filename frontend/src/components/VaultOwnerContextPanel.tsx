import React, { useEffect, useState } from "react";
import { StableButton } from "./StableButton";
import {
  createVaultExternalMeeting,
  cancelVaultMeeting,
  listVaultMeetings,
  publishVaultEducationalResource,
  rescheduleVaultMeeting,
  uploadMarketplaceImageFile,
  uploadMarketplaceVideoFile,
} from "../lib/api";

type VaultOwnerContextPanelProps = {
  token?: string | null;
  shopId?: number | null;
  blockId?: number | null;
  disabled?: boolean;
  lessonLabel?: string;
};

export default function VaultOwnerContextPanel({ token, shopId, blockId, disabled = false, lessonLabel = "selected Vault lesson" }: VaultOwnerContextPanelProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState("document");
  const [accessMode, setAccessMode] = useState<"free" | "protected">("protected");
  const [resourceUrl, setResourceUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [meetingDate, setMeetingDate] = useState("");
  const [meetingProvider, setMeetingProvider] = useState<"external_link" | "zoom" | "microsoft_teams">("external_link");
  const [meetingPosterFile, setMeetingPosterFile] = useState<File | null>(null);
  const [meetingTeaserFile, setMeetingTeaserFile] = useState<File | null>(null);
  const [meetings, setMeetings] = useState<any[]>([]);
  const [rescheduleDates, setRescheduleDates] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const ownerContext = Number(shopId || 0) > 0;
  const lessonContextReady = ownerContext && Number(blockId || 0) > 0 || Boolean(token);
  const contextToken = ownerContext ? "owner" : token;
  const context = { token: contextToken || "", shopId, blockId };

  useEffect(() => {
    let active = true;
    if ((!ownerContext && !token) || disabled) {
      setMeetings([]);
      return () => { active = false; };
    }
    void listVaultMeetings(context)
      .then((result) => {
        if (active) setMeetings(Array.isArray(result?.meetings) ? result.meetings : []);
      })
      .catch(() => {
        if (active) setMeetings([]);
      });
    return () => { active = false; };
  }, [blockId, disabled, ownerContext, shopId, token]);

  async function publishResource(event: React.FormEvent) {
    event.preventDefault();
    if (!lessonContextReady || disabled || !title.trim() || busy) return;
    setBusy("resource");
    setNotice("");
    try {
      await publishVaultEducationalResource({
        token: contextToken || "",
        shopId,
        blockId,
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
    if (!ownerContext && !token || disabled || !meetingTitle.trim() || !meetingUrl.trim() || busy) return;
    setBusy("meeting");
    setNotice("");
    try {
      let posterUrl = "";
      let teaserVideoUrl = "";
      if (meetingPosterFile) {
        const uploadedPoster = await uploadMarketplaceImageFile(meetingPosterFile, shopId, "marketplace");
        posterUrl = String(uploadedPoster?.storage_ref || uploadedPoster?.image_url || uploadedPoster?.url || uploadedPoster?.item?.image_url || "").trim();
      }
      if (meetingTeaserFile) {
        const uploadedTeaser = await uploadMarketplaceVideoFile(meetingTeaserFile, null, shopId, null, null, "marketplace");
        teaserVideoUrl = String(uploadedTeaser?.storage_ref || uploadedTeaser?.video_url || uploadedTeaser?.url || uploadedTeaser?.item?.video_url || "").trim();
      }
      await createVaultExternalMeeting({
        token: contextToken || "",
        shopId,
        blockId,
        title: meetingTitle.trim(),
        scheduled_at: meetingDate ? new Date(meetingDate).toISOString() : null,
        provider: meetingProvider,
        provider_url: meetingUrl.trim(),
        poster_url: posterUrl || undefined,
        teaser_video_url: teaserVideoUrl || undefined,
      });
      setMeetingTitle("");
      setMeetingUrl("");
      setMeetingDate("");
      setMeetingProvider("external_link");
      setMeetingPosterFile(null);
      setMeetingTeaserFile(null);
      const refreshed = await listVaultMeetings(context);
      setMeetings(Array.isArray(refreshed?.meetings) ? refreshed.meetings : []);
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
      {!lessonContextReady ? (
        <div style={{ marginTop: 12, color: "#8A4B08", fontWeight: 800, fontSize: 13 }}>
          Publish a Vault lesson before attaching lesson materials. You can still prepare a teaching session below.
        </div>
      ) : null}
      <div>
        {lessonContextReady ? (
        <>
          <form onSubmit={(event) => void publishResource(event)} style={{ display: "grid", gap: 8, marginTop: 14 }}>
            <strong style={{ color: "#0B1F33" }}>Attach material to {lessonLabel}</strong>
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
            <input type="file" required={!file} data-gmfn-action-root="true" data-cta-id="vault-owner.resource.file" onChange={(event) => setFile(event.target.files?.[0] || null)} />
            )}
            <StableButton kind="primary" type="submit" stableHeight={44} busy={busy === "resource"} disabled={disabled} debugId="vault-control.context.publish-resource">
              Publish material
            </StableButton>
          </form>
          <form onSubmit={(event) => void arrangeTeaching(event)} style={{ display: "grid", gap: 8, marginTop: 18 }}>
            <strong style={{ color: "#0B1F33" }}>Arrange teaching for {lessonLabel}</strong>
            <input value={meetingTitle} onChange={(event) => setMeetingTitle(event.target.value)} placeholder="Session subject" maxLength={140} required style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }} />
            <input value={meetingDate} onChange={(event) => setMeetingDate(event.target.value)} type="datetime-local" style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }} />
            <select value={meetingProvider} onChange={(event) => setMeetingProvider(event.target.value as typeof meetingProvider)} style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }}>
              <option value="external_link">External meeting link</option>
              <option value="zoom">Zoom link</option>
              <option value="microsoft_teams">Microsoft Teams link</option>
            </select>
            <input value={meetingUrl} onChange={(event) => setMeetingUrl(event.target.value)} placeholder="HTTPS Zoom, Teams or meeting link" type="url" required style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }} />
          <label style={{ color: "#51657A", fontSize: 12, fontWeight: 800 }}>Live poster image (optional)<input type="file" accept="image/*" data-gmfn-action-root="true" data-cta-id="vault-owner.meeting.poster" onChange={(event) => setMeetingPosterFile(event.target.files?.[0] || null)} style={{ display: "block", marginTop: 5 }} /></label>
          <label style={{ color: "#51657A", fontSize: 12, fontWeight: 800 }}>Short live teaser video (optional)<input type="file" accept="video/*" data-gmfn-action-root="true" data-cta-id="vault-owner.meeting.teaser" onChange={(event) => setMeetingTeaserFile(event.target.files?.[0] || null)} style={{ display: "block", marginTop: 5 }} /></label>
            <StableButton kind="secondary" type="submit" stableHeight={44} busy={busy === "meeting"} disabled={disabled} debugId="vault-control.context.arrange-meeting">
              Arrange teaching session
            </StableButton>
          </form>
          {meetings.length > 0 ? (
            <div style={{ display: "grid", gap: 8, marginTop: 18 }}>
              <strong style={{ color: "#0B1F33" }}>Manage teaching sessions</strong>
              {meetings.map((meeting) => {
                const meetingId = String(meeting.meeting_id || "");
                const status = String(meeting.status || meeting.meeting_status || "scheduled");
                return (
                  <div key={meetingId} style={{ padding: 10, borderRadius: 12, background: "#FFFFFF", border: "1px solid #D8E1EB" }}>
                    <div style={{ color: "#0B1F33", fontWeight: 900 }}>{meeting.title}</div>
                    <div style={{ color: "#51657A", fontSize: 12, marginTop: 3 }}>
                      {meeting.scheduled_at ? new Date(meeting.scheduled_at).toLocaleString() : "Time to be confirmed"} · {status}
                    </div>
                    {status !== "cancelled" ? (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                        <input
                          type="datetime-local"
                          value={rescheduleDates[meetingId] || ""}
                          onChange={(event) => setRescheduleDates((current) => ({ ...current, [meetingId]: event.target.value }))}
                          aria-label={`New time for ${meeting.title}`}
                          style={{ padding: 8, borderRadius: 8, border: "1px solid #CBD5E1" }}
                        />
                        <StableButton
                          kind="secondary"
                          type="button"
                          stableHeight={38}
                          busy={busy === `reschedule-${meetingId}`}
                          disabled={disabled || !rescheduleDates[meetingId]}
                          onClick={() => {
                            setBusy(`reschedule-${meetingId}`);
                            setNotice("");
                            void rescheduleVaultMeeting({
                              token: contextToken || "",
                              shopId,
                              blockId,
                              meetingId,
                              scheduled_at: new Date(rescheduleDates[meetingId]).toISOString(),
                            })
                              .then((result) => {
                                setMeetings((current) => current.map((item) => String(item.meeting_id) === meetingId ? result.meeting : item));
                                setNotice(result?.message || "Teaching session rescheduled.");
                              })
                              .catch((error: any) => setNotice(error?.message || "The teaching session could not be rescheduled."))
                              .finally(() => setBusy(""));
                          }}
                          debugId="vault-control.context.reschedule-meeting"
                        >
                          Reschedule
                        </StableButton>
                        <StableButton
                          kind="danger"
                          type="button"
                          stableHeight={38}
                          busy={busy === `cancel-${meetingId}`}
                          disabled={disabled}
                          onClick={() => {
                            setBusy(`cancel-${meetingId}`);
                            setNotice("");
                            void cancelVaultMeeting({ token: contextToken || "", shopId, blockId, meetingId })
                              .then((result) => {
                                setMeetings((current) => current.map((item) => String(item.meeting_id) === meetingId ? result.meeting : item));
                                setNotice(result?.message || "Teaching session cancelled.");
                              })
                              .catch((error: any) => setNotice(error?.message || "The teaching session could not be cancelled."))
                              .finally(() => setBusy(""));
                          }}
                          debugId="vault-control.context.cancel-meeting"
                        >
                          Cancel session
                        </StableButton>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}
        </>
        ) : (
          <form onSubmit={(event) => void arrangeTeaching(event)} style={{ display: "grid", gap: 8, marginTop: 14 }}>
            <strong style={{ color: "#0B1F33" }}>Prepare a teaching session</strong>
            <input value={meetingTitle} onChange={(event) => setMeetingTitle(event.target.value)} placeholder="Session subject" maxLength={140} required style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }} />
            <input value={meetingDate} onChange={(event) => setMeetingDate(event.target.value)} type="datetime-local" style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }} />
            <select value={meetingProvider} onChange={(event) => setMeetingProvider(event.target.value as typeof meetingProvider)} style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }}>
              <option value="external_link">External meeting link</option>
              <option value="zoom">Zoom link</option>
              <option value="microsoft_teams">Microsoft Teams link</option>
            </select>
            <input value={meetingUrl} onChange={(event) => setMeetingUrl(event.target.value)} placeholder="HTTPS Zoom, Teams or meeting link" type="url" required style={{ padding: 10, borderRadius: 10, border: "1px solid #CBD5E1" }} />
          <label style={{ color: "#51657A", fontSize: 12, fontWeight: 800 }}>Live poster image (optional)<input type="file" accept="image/*" data-gmfn-action-root="true" data-cta-id="vault-owner.meeting.poster.edit" onChange={(event) => setMeetingPosterFile(event.target.files?.[0] || null)} style={{ display: "block", marginTop: 5 }} /></label>
          <label style={{ color: "#51657A", fontSize: 12, fontWeight: 800 }}>Short live teaser video (optional)<input type="file" accept="video/*" data-gmfn-action-root="true" data-cta-id="vault-owner.meeting.teaser.edit" onChange={(event) => setMeetingTeaserFile(event.target.files?.[0] || null)} style={{ display: "block", marginTop: 5 }} /></label>
            <StableButton kind="secondary" type="submit" stableHeight={44} busy={busy === "meeting"} disabled={disabled} debugId="vault-control.context.arrange-meeting-draft">
              Save teaching draft
            </StableButton>
          </form>
        )}
      </div>
      {notice ? <div role="status" style={{ marginTop: 12, color: "#51657A", fontSize: 13, fontWeight: 800 }}>{notice}</div> : null}
    </section>
  );
}
