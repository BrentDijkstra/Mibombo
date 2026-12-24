import React from 'react';
import { Cake, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { daysUntilBirthday, formatBirthdayLabel } from '../lib/helpers';
import { MemberAvatar } from '../components/BrandLogo';
import { BirthdayMessagesSection } from '../components/BirthdayMessagesSection';
import { PageHeader } from '../components/UI';

export function BirthdaysPage() {
  const { members, siteConfig, setActivePage } = useApp();

  const sortedUpcoming = [...members]
    .map((m) => ({
      member: m,
      days: daysUntilBirthday(m.birthdayDay, m.birthdayMonth),
    }))
    .sort((a, b) => {
      if (a.days === null && b.days === null) return a.member.name.localeCompare(b.member.name);
      if (a.days === null) return 1;
      if (b.days === null) return -1;
      return a.days - b.days;
    });

  const nextUpcomingKey = sortedUpcoming.find((x) => x.days !== null)?.member.memberKey;
  const nextThree = sortedUpcoming.filter((x) => x.days !== null).slice(0, 3);

  return (
    <div className="space-y-4">
      <PageHeader
        title={siteConfig.pageTitles?.birthdays || 'Verjaardagen'}
        description={
          siteConfig.pageDescriptions?.birthdays ||
          'Verjaardagen en berichten voor de jarige. Alleen dag en maand worden getoond.'
        }
        action={
          <button
            type="button"
            onClick={() => setActivePage('mybombo')}
            className="liquid-btn-ghost h-9 px-3.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Mijn datum</span>
            <ArrowRight className="h-3.5 w-3.5 text-[#7FB3D5]" />
          </button>
        }
      />

      {nextThree.length > 0 && (
        <section className="grid grid-cols-1 gap-2.5">
          {nextThree.map(({ member, days }) => (
            <div key={member.memberKey} className="glass-panel rounded-[22px] p-4 flex items-center gap-3.5">
              <MemberAvatar
                name={member.displayName || member.name}
                photoUrl={member.photoUrl}
                size="md"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#7FB3D5] tabular-nums">
                  {days === 0 ? 'Vandaag jarig' : `Over ${days} ${days === 1 ? 'dag' : 'dagen'}`}
                </p>
                <p className="text-base font-semibold text-[#F2F6FA] truncate">
                  {member.displayName || member.name}
                </p>
                <p className="text-xs text-[#98A9BE]">
                  {formatBirthdayLabel(member.birthdayDay, member.birthdayMonth)}
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-2.5">
        <div className="flex items-center gap-2 px-1">
          <Cake className="h-4 w-4 text-[#7FB3D5]" />
          <h2 className="text-sm font-semibold text-[#F2F6FA]">
            Alle {members.length} groepsleden
          </h2>
        </div>

        <div className="space-y-2.5">
          {sortedUpcoming.map(({ member, days }) => (
            <article key={member.memberKey} className="glass-panel rounded-[22px] p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MemberAvatar
                    name={member.displayName || member.name}
                    photoUrl={member.photoUrl}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F2F6FA] truncate">
                      {member.displayName || member.name}
                    </p>
                    <p className="text-[11.5px] text-[#98A9BE]">
                      {member.isAdmin ? 'Beheerder' : 'Groepslid'}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-medium text-[#F2F6FA]">
                    {formatBirthdayLabel(member.birthdayDay, member.birthdayMonth)}
                  </p>
                  {days !== null && (
                    <p className="text-[11.5px] text-[#7FB3D5] tabular-nums">
                      {days === 0 ? 'Vandaag!' : `over ${days} dagen`}
                    </p>
                  )}
                </div>
              </div>

              <BirthdayMessagesSection
                member={member}
                defaultOpen={days === 0 || member.memberKey === nextUpcomingKey}
              />
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
