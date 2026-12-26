import { describe, expect, it } from "vitest";
import { doorFromQuery, missingToPublish } from "@/lib/deal-room";
import { fileContent, isSecretLine, scrubText } from "@/lib/dealroom-file";

describe("deal room doors", () => {
  it("opens fans unless the link names brands, and sends investor links to fans", () => {
    expect(doorFromQuery(null)).toBe("fans");
    expect(doorFromQuery("brands")).toBe("brands");
    expect(doorFromQuery("investors")).toBe("fans");
    expect(doorFromQuery("other")).toBe("fans");
  });

  it("lists what is still missing before a pitch can publish", () => {
    expect(missingToPublish({ cover: "", story: "", goal: "", deadline: "", socials: [], pastWork: [] })).toEqual([
      "A cover image",
      "A story",
      "A goal in CAD",
      "A deadline",
      "A verified social or a past-work link",
    ]);
    expect(missingToPublish({
      cover: "/cover.jpg",
      story: "A real story",
      goal: "5000",
      deadline: "2027-06-01",
      socials: [{ verified: false }],
      pastWork: [{ url: "https://rhozeland.com/project/sefra-cozal" }],
    })).toEqual([]);
    expect(missingToPublish({
      cover: "/cover.jpg",
      story: "A real story",
      goal: "5000",
      deadline: "2027-06-01",
      socials: [],
      pastWork: [{ url: "https://example.com" }],
      fundsTotal: 80,
    })).toEqual(["A fund split that adds up to 100"]);
  });

  it("keeps the private house figures off the public door", () => {
    const house = fileContent({ slug: "rhozeland-house" });
    const blob = JSON.stringify(house?.public);
    expect(isSecretLine({ text: "More than tripled 2025 revenue over 2024" })).toBe(true);
    expect(blob).not.toContain("tripled");
    expect(blob).not.toContain("42 paying");
    expect(blob).not.toContain("210000");
    expect(house?.gated.funds).toHaveLength(3);
    expect(scrubText({ text: "It grew. It sits inside Rhozeland's broader $350,000 pre-seed raise." })).not.toContain("350");
    expect(house?.public.faq.some((item) => /investor/i.test(item.q) || /investor/i.test(item.a))).toBe(false);
  });

  it("drops the Server Incognito livestream date and prints the window", () => {
    const room = fileContent({ slug: "server-incognito" });
    const blob = JSON.stringify(room?.public);
    expect(blob).toContain("July 10 to August 9, 2025");
    expect(blob.toLowerCase()).not.toContain("livestream recorded");
  });
});
