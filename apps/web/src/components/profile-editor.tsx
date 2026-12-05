"use client";

import type { ProfileData, ResumeData } from "@jobhunt/shared";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { saveProfile } from "@/app/[locale]/profile/actions";

type Work = ProfileData["work"][number];
type Education = ProfileData["education"][number];
type Language = ProfileData["languages"][number];
type Certification = ProfileData["certifications"][number];
type Link = ProfileData["basics"]["links"][number];

const inputCls =
  "w-full rounded-md border border-stone-300 bg-white px-2.5 py-1.5 text-sm focus:border-stone-500 focus:outline-none";

/** Empty input means "not given", stored as null. */
const orNull = (v: string) => (v.trim() ? v : null);

function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs font-medium text-stone-500">{label}</span>
      {children}
    </label>
  );
}

function Text({ value, onChange, placeholder }: { value: string | null; onChange: (v: string | null) => void; placeholder?: string }) {
  return <input className={inputCls} value={value ?? ""} placeholder={placeholder} onChange={(e) => onChange(orNull(e.target.value))} />;
}

function Section({ title, onAdd, addLabel, children }: { title: string; onAdd?: () => void; addLabel?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-stone-200 bg-white p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-medium">{title}</h2>
        {onAdd && (
          <button type="button" onClick={onAdd} className="text-sm text-stone-600 hover:text-stone-900">
            + {addLabel}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

function Item({ onRemove, removeLabel, children }: { onRemove: () => void; removeLabel: string; children: ReactNode }) {
  return (
    <div className="relative mb-4 rounded-md border border-stone-100 bg-stone-50 p-4 last:mb-0">
      <button type="button" onClick={onRemove} className="absolute right-3 top-2 text-xs text-stone-400 hover:text-red-600">
        {removeLabel}
      </button>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}

/** Updates one element of a list immutably. */
function at<T>(list: T[], i: number, patch: Partial<T>): T[] {
  return list.map((x, j) => (j === i ? { ...x, ...patch } : x));
}

const splitLines = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean);
const splitSkills = (s: string) => s.split(/[,，、\n]/).map((x) => x.trim()).filter(Boolean);

export function ProfileEditor({ initial, resumeFileName }: { initial: ProfileData; resumeFileName: string | null }) {
  const t = useTranslations("profile");
  const [p, setP] = useState<ProfileData>(initial);
  // Lists edited as free text keep the raw text, so typing a comma or newline isn't swallowed.
  const [skillsText, setSkillsText] = useState(initial.skills.join(", "));
  const [highlightsText, setHighlightsText] = useState(initial.work.map((w) => w.highlights.join("\n")));
  const [sourceResumeId, setSourceResumeId] = useState<string | null>(null);
  const [fileName, setFileName] = useState(resumeFileName);
  const [upload, setUpload] = useState<{ state: "idle" | "parsing" | "parsed" } | { state: "error"; error: string }>({ state: "idle" });
  const [save, setSave] = useState<"idle" | "saved" | "error">("idle");
  const [saving, startSave] = useTransition();
  const fileInput = useRef<HTMLInputElement>(null);

  const set = (patch: Partial<ProfileData>) => {
    setP((cur) => ({ ...cur, ...patch }));
    setSave("idle");
  };
  const setBasics = (patch: Partial<ProfileData["basics"]>) => set({ basics: { ...p.basics, ...patch } });
  const setAnswers = (patch: Partial<ProfileData["answers"]>) => set({ answers: { ...p.answers, ...patch } });

  async function onFile(file: File) {
    setUpload({ state: "parsing" });
    const body = new FormData();
    body.append("file", file);
    try {
      const res = await fetch("/api/resume/parse", { method: "POST", body });
      const json = (await res.json()) as { data?: ResumeData; resumeId?: string; error?: string };
      if (!res.ok || !json.data) {
        setUpload({ state: "error", error: json.error ?? "failed" });
        return;
      }
      const data = json.data;
      // The parse replaces everything from the resume, but keeps the user's own answers.
      set({ ...data, basics: { ...data.basics, email: data.basics.email ?? p.basics.email } });
      setSkillsText(data.skills.join(", "));
      setHighlightsText(data.work.map((w) => w.highlights.join("\n")));
      setSourceResumeId(json.resumeId ?? null);
      setFileName(file.name);
      setUpload({ state: "parsed" });
    } catch {
      setUpload({ state: "error", error: "failed" });
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  function onSave() {
    const data: ProfileData = {
      ...p,
      skills: splitSkills(skillsText),
      work: p.work.map((w, i) => ({ ...w, highlights: splitLines(highlightsText[i] ?? "") })),
    };
    startSave(async () => {
      const res = await saveProfile(data, sourceResumeId);
      setSave(res.ok ? "saved" : "error");
    });
  }

  const remove = t("remove");
  const triState = (v: boolean | null) => (v === null ? "" : v ? "yes" : "no");
  const fromTriState = (v: string) => (v === "" ? null : v === "yes");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="mt-1 text-sm text-stone-600">{t("intro")}</p>
      </div>

      <section className="rounded-lg border-2 border-dashed border-stone-300 bg-white p-5">
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            disabled={upload.state === "parsing"}
            onClick={() => fileInput.current?.click()}
            className="rounded-md bg-stone-900 px-4 py-2 text-sm text-white hover:bg-stone-700 disabled:opacity-50"
          >
            {upload.state === "parsing" ? t("parsing") : fileName ? t("reupload") : t("upload")}
          </button>
          <span className="text-sm text-stone-500">{fileName ? t("currentFile", { name: fileName }) : t("uploadHint")}</span>
          <input
            ref={fileInput}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
          />
        </div>
        {upload.state === "parsed" && <p className="mt-3 text-sm text-emerald-700">{t("parsed")}</p>}
        {upload.state === "error" && <p className="mt-3 text-sm text-red-600">{t(`errors.${upload.error}` as "errors.failed")}</p>}
      </section>

      <Section title={t("basics")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("fullName")} wide>
            <Text value={p.basics.fullName} onChange={(v) => setBasics({ fullName: v })} />
          </Field>
          <Field label={t("firstName")}>
            <Text value={p.basics.firstName} onChange={(v) => setBasics({ firstName: v })} />
          </Field>
          <Field label={t("lastName")}>
            <Text value={p.basics.lastName} onChange={(v) => setBasics({ lastName: v })} />
          </Field>
          <Field label={t("email")}>
            <Text value={p.basics.email} onChange={(v) => setBasics({ email: v })} />
          </Field>
          <Field label={t("phone")}>
            <Text value={p.basics.phone} onChange={(v) => setBasics({ phone: v })} />
          </Field>
          <Field label={t("city")}>
            <Text value={p.basics.city} onChange={(v) => setBasics({ city: v })} />
          </Field>
          <Field label={t("country")}>
            <Text value={p.basics.country} placeholder="TW / US" onChange={(v) => setBasics({ country: v?.toUpperCase() ?? null })} />
          </Field>
          <Field label={t("headline")} wide>
            <Text value={p.basics.headline} onChange={(v) => setBasics({ headline: v })} />
          </Field>
          <Field label={t("summary")} wide>
            <textarea className={inputCls} rows={3} value={p.basics.summary ?? ""} onChange={(e) => setBasics({ summary: orNull(e.target.value) })} />
          </Field>
        </div>
        <div className="mt-4">
          <span className="mb-1 block text-xs font-medium text-stone-500">{t("links")}</span>
          {p.basics.links.map((l, i) => (
            <div key={i} className="mb-2 flex gap-2">
              <input className={`${inputCls} max-w-36`} value={l.label} placeholder="LinkedIn" onChange={(e) => setBasics({ links: at<Link>(p.basics.links, i, { label: e.target.value }) })} />
              <input className={inputCls} value={l.url} placeholder="https://" onChange={(e) => setBasics({ links: at<Link>(p.basics.links, i, { url: e.target.value }) })} />
              <button type="button" onClick={() => setBasics({ links: p.basics.links.filter((_, j) => j !== i) })} className="px-2 text-xs text-stone-400 hover:text-red-600">
                {remove}
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setBasics({ links: [...p.basics.links, { label: "", url: "" }] })} className="text-sm text-stone-600 hover:text-stone-900">
            + {t("addLink")}
          </button>
        </div>
      </Section>

      <Section
        title={t("work")}
        addLabel={t("addWork")}
        onAdd={() => {
          set({ work: [...p.work, { company: "", title: "", location: null, startDate: null, endDate: null, current: false, highlights: [] }] });
          setHighlightsText([...highlightsText, ""]);
        }}
      >
        {p.work.length === 0 && <p className="text-sm text-stone-400">{t("none")}</p>}
        {p.work.map((w, i) => (
          <Item
            key={i}
            removeLabel={remove}
            onRemove={() => {
              set({ work: p.work.filter((_, j) => j !== i) });
              setHighlightsText(highlightsText.filter((_, j) => j !== i));
            }}
          >
            <Field label={t("company")}>
              <input className={inputCls} value={w.company} onChange={(e) => set({ work: at<Work>(p.work, i, { company: e.target.value }) })} />
            </Field>
            <Field label={t("jobTitle")}>
              <input className={inputCls} value={w.title} onChange={(e) => set({ work: at<Work>(p.work, i, { title: e.target.value }) })} />
            </Field>
            <Field label={t("startDate")}>
              <Text value={w.startDate} placeholder="2022-03" onChange={(v) => set({ work: at<Work>(p.work, i, { startDate: v }) })} />
            </Field>
            <Field label={t("endDate")}>
              {w.current ? (
                <input className={`${inputCls} text-stone-400`} disabled value={t("present")} />
              ) : (
                <Text value={w.endDate} placeholder="2024-06" onChange={(v) => set({ work: at<Work>(p.work, i, { endDate: v }) })} />
              )}
            </Field>
            <Field label={t("location")}>
              <Text value={w.location} onChange={(v) => set({ work: at<Work>(p.work, i, { location: v }) })} />
            </Field>
            <label className="flex items-end gap-2 pb-2 text-sm text-stone-600">
              <input type="checkbox" checked={w.current} onChange={(e) => set({ work: at<Work>(p.work, i, { current: e.target.checked, endDate: e.target.checked ? null : w.endDate }) })} />
              {t("current")}
            </label>
            <Field label={t("highlights")} wide>
              <textarea
                className={inputCls}
                rows={4}
                value={highlightsText[i] ?? ""}
                onChange={(e) => {
                  setHighlightsText(highlightsText.map((h, j) => (j === i ? e.target.value : h)));
                  setSave("idle");
                }}
              />
            </Field>
          </Item>
        ))}
      </Section>

      <Section
        title={t("education")}
        addLabel={t("addEducation")}
        onAdd={() => set({ education: [...p.education, { school: "", degree: null, field: null, startDate: null, endDate: null, gpa: null }] })}
      >
        {p.education.length === 0 && <p className="text-sm text-stone-400">{t("none")}</p>}
        {p.education.map((ed, i) => (
          <Item key={i} removeLabel={remove} onRemove={() => set({ education: p.education.filter((_, j) => j !== i) })}>
            <Field label={t("school")} wide>
              <input className={inputCls} value={ed.school} onChange={(e) => set({ education: at<Education>(p.education, i, { school: e.target.value }) })} />
            </Field>
            <Field label={t("degree")}>
              <Text value={ed.degree} onChange={(v) => set({ education: at<Education>(p.education, i, { degree: v }) })} />
            </Field>
            <Field label={t("field")}>
              <Text value={ed.field} onChange={(v) => set({ education: at<Education>(p.education, i, { field: v }) })} />
            </Field>
            <Field label={t("startDate")}>
              <Text value={ed.startDate} onChange={(v) => set({ education: at<Education>(p.education, i, { startDate: v }) })} />
            </Field>
            <Field label={t("endDate")}>
              <Text value={ed.endDate} onChange={(v) => set({ education: at<Education>(p.education, i, { endDate: v }) })} />
            </Field>
            <Field label={t("gpa")}>
              <Text value={ed.gpa} onChange={(v) => set({ education: at<Education>(p.education, i, { gpa: v }) })} />
            </Field>
          </Item>
        ))}
      </Section>

      <Section title={t("skills")}>
        <textarea
          className={inputCls}
          rows={3}
          value={skillsText}
          placeholder={t("skillsHint")}
          onChange={(e) => {
            setSkillsText(e.target.value);
            setSave("idle");
          }}
        />
      </Section>

      <Section title={t("languages")} addLabel={t("addLanguage")} onAdd={() => set({ languages: [...p.languages, { language: "", proficiency: null }] })}>
        {p.languages.length === 0 && <p className="text-sm text-stone-400">{t("none")}</p>}
        {p.languages.map((l, i) => (
          <Item key={i} removeLabel={remove} onRemove={() => set({ languages: p.languages.filter((_, j) => j !== i) })}>
            <Field label={t("language")}>
              <input className={inputCls} value={l.language} onChange={(e) => set({ languages: at<Language>(p.languages, i, { language: e.target.value }) })} />
            </Field>
            <Field label={t("proficiency")}>
              <Text value={l.proficiency} onChange={(v) => set({ languages: at<Language>(p.languages, i, { proficiency: v }) })} />
            </Field>
          </Item>
        ))}
      </Section>

      <Section
        title={t("certifications")}
        addLabel={t("addCertification")}
        onAdd={() => set({ certifications: [...p.certifications, { name: "", issuer: null, date: null }] })}
      >
        {p.certifications.length === 0 && <p className="text-sm text-stone-400">{t("none")}</p>}
        {p.certifications.map((c, i) => (
          <Item key={i} removeLabel={remove} onRemove={() => set({ certifications: p.certifications.filter((_, j) => j !== i) })}>
            <Field label={t("certName")} wide>
              <input className={inputCls} value={c.name} onChange={(e) => set({ certifications: at<Certification>(p.certifications, i, { name: e.target.value }) })} />
            </Field>
            <Field label={t("issuer")}>
              <Text value={c.issuer} onChange={(v) => set({ certifications: at<Certification>(p.certifications, i, { issuer: v }) })} />
            </Field>
            <Field label={t("date")}>
              <Text value={c.date} onChange={(v) => set({ certifications: at<Certification>(p.certifications, i, { date: v }) })} />
            </Field>
          </Item>
        ))}
      </Section>

      <Section title={t("answers")}>
        <p className="-mt-2 mb-4 text-sm text-stone-500">{t("answersHint")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t("usWorkAuthorized")}>
            <select className={inputCls} value={triState(p.answers.usWorkAuthorized)} onChange={(e) => setAnswers({ usWorkAuthorized: fromTriState(e.target.value) })}>
              <option value="">{t("unset")}</option>
              <option value="yes">{t("yes")}</option>
              <option value="no">{t("no")}</option>
            </select>
          </Field>
          <Field label={t("needsSponsorship")}>
            <select className={inputCls} value={triState(p.answers.needsSponsorship)} onChange={(e) => setAnswers({ needsSponsorship: fromTriState(e.target.value) })}>
              <option value="">{t("unset")}</option>
              <option value="yes">{t("yes")}</option>
              <option value="no">{t("no")}</option>
            </select>
          </Field>
          <Field label={t("noticePeriod")}>
            <Text value={p.answers.noticePeriod} onChange={(v) => setAnswers({ noticePeriod: v })} />
          </Field>
          <Field label={t("expectedSalary")}>
            <Text value={p.answers.expectedSalary} onChange={(v) => setAnswers({ expectedSalary: v })} />
          </Field>
        </div>
      </Section>

      <div className="sticky bottom-0 -mx-4 flex items-center gap-4 border-t border-stone-200 bg-stone-50/95 px-4 py-3">
        <button
          type="button"
          onClick={onSave}
          disabled={saving}
          className="rounded-md bg-stone-900 px-5 py-2 text-sm text-white hover:bg-stone-700 disabled:opacity-50"
        >
          {saving ? t("saving") : t("save")}
        </button>
        {save === "saved" && <span className="text-sm text-emerald-700">{t("saved")}</span>}
        {save === "error" && <span className="text-sm text-red-600">{t("saveError")}</span>}
      </div>
    </div>
  );
}
