import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { Award, BadgeCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/format";
import type { Certificate } from "@/lib/types";

/**
 * A titled card used across the profile: an optional icon, a title, an
 * optional count on the right and a body. Used for every sidebar block so
 * the profile keeps one consistent rhythm.
 */
export function ProfilePanel({
  icon: Icon,
  title,
  count,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
        {Icon ? <Icon className="h-4 w-4 text-slate-400" /> : null}
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {typeof count === "number" && count > 0 ? (
          <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600">
            {count}
          </span>
        ) : null}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

/** Skill tags. */
export function ProfileSkillsPanel({ skills }: { skills: string[] }) {
  return (
    <ProfilePanel title="Skills" count={skills.length}>
      {skills.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {skills.map((skill) => (
            <Badge key={skill} variant="default">
              {skill}
            </Badge>
          ))}
        </div>
      ) : (
        <p className="text-sm text-slate-500">
          No skills listed yet — this member has not added their toolkit.
        </p>
      )}
    </ProfilePanel>
  );
}

/** Interest tags. */
export function ProfileInterestsPanel({ interests }: { interests: string[] }) {
  return (
    <ProfilePanel title="Areas of interest" count={interests.length}>
      {interests.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {interests.map((interest) => (
            <Badge key={interest} variant="outline">
              {interest}
            </Badge>
          ))}
        </div>
      ) : (
        <p className="text-sm text-slate-500">
          No interests listed yet.
        </p>
      )}
    </ProfilePanel>
  );
}

/** Certificates earned by the member. */
export function ProfileCertificatesPanel({
  certificates,
}: {
  certificates: Pick<Certificate, "id" | "title" | "code" | "issued_at">[];
}) {
  return (
    <ProfilePanel icon={Award} title="Certificates" count={certificates.length}>
      {certificates.length > 0 ? (
        <ul className="space-y-2">
          {certificates.map((certificate) => (
            <li key={certificate.id}>
              <Link
                href={`/certificates/${certificate.code}`}
                className="group block rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 transition-colors hover:border-emerald-300 hover:bg-emerald-50"
              >
                <div className="flex items-start gap-2">
                  <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium leading-5 text-emerald-900 group-hover:text-emerald-800">
                      {certificate.title}
                    </div>
                    <div className="mt-0.5 text-xs text-emerald-700/80">
                      Issued {formatDate(certificate.issued_at)}
                    </div>
                    <div className="mt-1 truncate font-mono text-[11px] uppercase tracking-wide text-emerald-700/70">
                      {certificate.code}
                    </div>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-slate-500">No certificates earned yet.</p>
      )}
    </ProfilePanel>
  );
}
