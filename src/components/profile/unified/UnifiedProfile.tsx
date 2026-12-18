import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  ACCOUNT_TYPES,
  SECTION_LABEL,
  SECTIONS_BY_ACCOUNT,
  isSectionVisible,
  normalizeProfileTab,
  visibleSections,
  type AccountType,
  type ProfileSectionId,
  type PublicProfileLike,
} from "@/lib/profile/account";
import type { PreviewSectionData } from "@/lib/profile/preview";
import { SectionBody } from "./SectionViews";
import { useProfileSectionData } from "./useSectionData";
import ProfilePublicEditor from "./ProfilePublicEditor";

export default function UnifiedProfile({
  profile,
  accountType,
  userId,
  isManager,
  isOwner,
  previewSections,
  onStartProject,
}: {
  profile: PublicProfileLike;
  accountType: AccountType;
  userId: string;
  isManager: boolean;
  isOwner: boolean;
  previewSections: PreviewSectionData | null;
  onStartProject?: () => void;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [editorOpen, setEditorOpen] = useState(false);
  const all = SECTIONS_BY_ACCOUNT[accountType];
  const tabs = isManager ? all : visibleSections(accountType, profile.section_visibility, false);
  const requested = normalizeProfileTab(searchParams.get("tab"));
  const active: ProfileSectionId = requested && tabs.includes(requested) ? requested : (tabs[0] ?? "overview");
  const { data, isLoading } = useProfileSectionData({
    userId,
    section: active,
    account: accountType,
    isManager,
    enabled: !previewSections,
    preview: previewSections,
  });

  const select = (section: ProfileSectionId) => {
    const next = new URLSearchParams(searchParams);
    next.set("tab", section);
    setSearchParams(next, { replace: true });
  };

  const hiddenFromPublic = isManager && !isSectionVisible(accountType, active, profile.section_visibility, false);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {tabs.map((section) => {
            const hidden = isManager && !isSectionVisible(accountType, section, profile.section_visibility, false);
            const selected = section === active;
            return (
              <button
                key={section}
                type="button"
                onClick={() => select(section)}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium",
                  selected
                    ? "border-[#231F20] bg-[#231F20] text-white"
                    : "border-border bg-card text-muted-foreground",
                )}
              >
                {SECTION_LABEL[section]}
                {hidden && <span className="ml-1 inline-block h-1.5 w-1.5 rounded-full rhoze-gradient align-middle" />}
              </button>
            );
          })}
        </div>
        {isManager && !previewSections && (
          <button
            type="button"
            onClick={() => setEditorOpen(true)}
            className="shrink-0 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground"
          >
            Manage page
          </button>
        )}
      </div>
      {hiddenFromPublic && (
        <p className="text-xs text-muted-foreground">This section is hidden on the public profile. The yellow dot marks hidden sections.</p>
      )}
      <SectionBody
        section={active}
        account={accountType}
        profile={profile}
        userId={userId}
        isManager={isManager}
        data={data}
        isLoading={isLoading}
        preview={!!previewSections}
        onStartProject={onStartProject}
      />
      {isManager && !previewSections && (
        <ProfilePublicEditor
          open={editorOpen}
          onOpenChange={setEditorOpen}
          profile={profile}
          userId={userId}
          isOwner={isOwner}
          accountType={accountType}
        />
      )}
    </div>
  );
}

export const ACCOUNT_TYPE_OPTIONS = ACCOUNT_TYPES;
