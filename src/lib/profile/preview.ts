import type { AccountType, PublicProfileLike } from "./account";

export type PreviewPerson = {
  user_id: string;
  display_name: string;
  username: string;
  headline?: string;
  avatar_url?: string | null;
};

export type PreviewProject = {
  id: string;
  title: string;
  description?: string;
  status?: string;
  cover_color?: string;
};

export type PreviewWork = {
  id: string;
  title: string;
  kind: string;
};

export type PreviewSectionData = {
  projects: PreviewProject[];
  works: PreviewWork[];
  following: PreviewPerson[];
  supported: PreviewProject[];
  saved: { id: string; item_type: string; title: string }[];
  activity: { id: string; action: string; title: string }[];
  opportunities: { id: string; title: string; category: string; listing_type: string; description?: string }[];
  collaborations: PreviewProject[];
  partnerships: { id: string; partner_name: string; summary?: string; status?: string }[];
  team: { id: string; display_name: string; role_title?: string }[];
  disclosures: { id: string; title: string; summary?: string; relationship: string; project_id?: string }[];
  badges: { id: string; label: string; description: string }[];
};

export type PreviewBundle = {
  account: AccountType;
  profile: PublicProfileLike & {
    user_id: string;
    is_public: boolean;
    created_at: string;
  };
  sections: PreviewSectionData;
  signals: {
    verifiedWorks: number;
    totalWorks: number;
    contributions: number;
    flowPosts30d: number;
    eventsHosted: number;
  };
};

const emptySections = (): PreviewSectionData => ({
  projects: [],
  works: [],
  following: [],
  supported: [],
  saved: [],
  activity: [],
  opportunities: [],
  collaborations: [],
  partnerships: [],
  team: [],
  disclosures: [],
  badges: [
    { id: "pass", label: "Rhoze Pass", description: "Member of Rhozeland" },
  ],
});

export function buildPreview(account: AccountType): PreviewBundle {
  const created_at = "2025-06-01T00:00:00.000Z";
  const base = {
    user_id: "sample",
    is_public: true,
    created_at,
    location: "Toronto",
    available: true,
    verification_status: account === "supporter" ? "unverified" : "verified",
    verified_pro_at: account === "creator" ? created_at : null,
  };

  if (account === "creator") {
    return {
      account,
      signals: { verifiedWorks: 4, totalWorks: 12, contributions: 9, flowPosts30d: 6, eventsHosted: 2 },
      profile: {
        ...base,
        account_type: "creator",
        display_name: "Amina Cole",
        username: "aminacole",
        headline: "Director and editor",
        bio: "Toronto director building short films and live visual worlds with small crews.",
        introduction: "I direct, edit, and art-direct work for musicians and independent brands. The overview is the short version. The portfolio is the proof.",
        creator_roles: ["Director", "Editor"],
        skills: ["Short film", "Live visuals", "Color"],
        mediums: ["Film", "Visual"],
        availability_note: "Booking spring sessions",
        website_url: "https://rhozeland.app",
        work_preferences: "Small crews, clear schedules, credit on the work.",
        looking_for: {
          collaborations: "Musicians finishing a visual EP.",
          team: "A producer who likes practical sets.",
          funding: "Finishing funds for a 12-minute short.",
          partnerships: "Brands that want a film, not a template.",
          opportunities: "Festival and residency calls.",
        },
        services: [
          { id: "s1", title: "Short film direction", summary: "Concept through picture lock.", rate_label: "Project rate, shared up front", available: true },
          { id: "s2", title: "Edit", summary: "Assembly and finish for music films.", rate_label: "Day rate on request", available: true },
        ],
        experience: [
          { id: "e1", title: "Director", org: "Independent", period: "2023 — now", summary: "Short films and live visuals." },
        ],
        section_visibility: { services: true, looking_for: true },
      },
      sections: {
        ...emptySections(),
        projects: [
          { id: "p1", title: "North Window", description: "A short about a night shift.", status: "active", cover_color: "#231F20" },
          { id: "p2", title: "Platform Tapes", description: "Completed live session film.", status: "completed", cover_color: "#231F20" },
        ],
        works: [
          { id: "w1", title: "North Window stills", kind: "image" },
          { id: "w2", title: "Platform Tapes cut", kind: "video" },
        ],
        badges: [
          { id: "pass", label: "Rhoze Pass", description: "Creator milestone" },
          { id: "ship", label: "Shipped a release", description: "Published a public project" },
        ],
      },
    };
  }

  if (account === "supporter") {
    return {
      account,
      signals: { verifiedWorks: 0, totalWorks: 0, contributions: 6, flowPosts30d: 3, eventsHosted: 0 },
      profile: {
        ...base,
        account_type: "supporter",
        display_name: "Jules Park",
        username: "julespark",
        bio: "Goes to the shows and keeps a short list of work worth backing.",
        introduction: "I follow directors, musicians, and the odd brand that still commissions films.",
        interests: ["Film", "Music", "Live shows"],
        mediums: ["Film"],
        location: "Toronto",
        section_visibility: { saved: true, activity: true, supported: true },
      },
      sections: {
        ...emptySections(),
        following: [
          { user_id: "c1", display_name: "Amina Cole", username: "aminacole", headline: "Director" },
          { user_id: "c2", display_name: "North Room", username: "northroom", headline: "Label" },
        ],
        supported: [
          { id: "p1", title: "North Window", description: "Cheered on the public project page.", status: "active" },
        ],
        saved: [
          { id: "sv1", item_type: "creator", title: "Amina Cole" },
          { id: "sv2", item_type: "work", title: "Platform Tapes cut" },
        ],
        activity: [
          { id: "a1", action: "like", title: "Platform Tapes" },
          { id: "a2", action: "comment", title: "North Window" },
        ],
      },
    };
  }

  if (account === "brand") {
    return {
      account,
      signals: { verifiedWorks: 1, totalWorks: 3, contributions: 4, flowPosts30d: 2, eventsHosted: 3 },
      profile: {
        ...base,
        account_type: "brand",
        display_name: "North Room",
        username: "northroom",
        headline: "Toronto record label",
        bio: "A small label and production office. We commission films, sessions, and tours.",
        introduction: "North Room works with artists who already have a point of view.",
        industry: "Music",
        mission: "Ship records and the pictures that belong with them.",
        location: "Toronto",
        website_url: "https://rhozeland.app",
        mediums: ["Music", "Film"],
        section_visibility: { team: true },
      },
      sections: {
        ...emptySections(),
        opportunities: [
          { id: "o1", title: "Session director", category: "Film", listing_type: "open_call", description: "A two-day session film. Treatment first." },
        ],
        collaborations: [
          { id: "p3", title: "Platform Tapes", description: "Completed film with Amina Cole.", status: "completed" },
        ],
        partnerships: [
          { id: "pa1", partner_name: "Rhozeland", summary: "House partner for Toronto premieres.", status: "active" },
        ],
        supported: [
          { id: "p1", title: "North Window", description: "Public support. No spend shown.", status: "active" },
        ],
        team: [
          { id: "t1", display_name: "Leah Osman", role_title: "Label manager" },
        ],
        disclosures: [
          { id: "d1", title: "North Window", summary: "Supported release.", relationship: "supported" },
        ],
      },
    };
  }

  return {
    account,
    signals: { verifiedWorks: 0, totalWorks: 0, contributions: 3, flowPosts30d: 1, eventsHosted: 0 },
    profile: {
      ...base,
      account_type: "investor",
      display_name: "Sable & Co",
      username: "sableco",
      investor_kind: "organization",
      headline: "Backs early creative companies",
      bio: "A small Toronto office that meets creators in public and keeps terms off the profile.",
      introduction: "We look at music, film, and tools around them. What you see here is only what we have chosen to share.",
      investment_interests: ["Music", "Film", "Tools"],
      preferred_stages: ["Early", "First release"],
      location: "Toronto",
      section_visibility: { portfolio: true, supported: true, activity: true },
    },
    sections: {
      ...emptySections(),
      disclosures: [
        { id: "d1", title: "North Window", summary: "Disclosed investment. Terms stay in the private dashboard.", relationship: "investment" },
      ],
      supported: [
        { id: "p1", title: "Platform Tapes", description: "Disclosure permitted by the project.", status: "completed" },
      ],
      activity: [
        { id: "a1", action: "comment", title: "Open studio night" },
      ],
      badges: [
        { id: "pass", label: "Rhoze Pass", description: "Investor milestone" },
      ],
    },
  };
}
