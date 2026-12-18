import { describe, expect, it } from "vitest";
import {
  allTimePeople,
  leaderboardHref,
  mergeAppStandings,
  type Historical,
  type Standing,
} from "@/lib/leaderboard";

const standings: Standing[] = [
  { slug: "m-c6ac7c", display_name: "Madi", photo_url: "https://example.com/madi.jpg", xp: 2100, contributions: 8, rank_position: 1 },
  { slug: "indol-stic-66c256", display_name: "Indoléstic", photo_url: null, xp: 1525, contributions: 4, rank_position: 2 },
  { slug: "brandybelt-gmail-com-bf3be7", display_name: "brandybelt@gmail.com", photo_url: null, xp: 1000, contributions: 2, rank_position: 3 },
  { slug: "kage-632291", display_name: "KAGE", photo_url: null, xp: 1000, contributions: 2, rank_position: 3 },
  { slug: "akash-george-1e8869", display_name: "Akash George", photo_url: null, xp: 0, contributions: 0, rank_position: 4 },
  { slug: "melissa-cortese-1255cf", display_name: "Melissa Cortese", photo_url: null, xp: 0, contributions: 0, rank_position: 4 },
  { slug: "misr4-87f8a5", display_name: "misR4", photo_url: null, xp: 0, contributions: 0, rank_position: 4 },
];

const history: Historical[] = [
  { id: "7e6abdc4-c742-43da-90ed-781c5db06115", username: "@Stefann", points: 4025 },
  { id: "f3dc249e-e96f-409f-97e0-ce09371e268a", username: "@Julien Thomas", points: 2625 },
  { id: "79fe0eb1-90eb-45ac-b203-4905f829514b", username: "@mohadifo", points: 1960 },
  { id: "c6106bcb-7761-42b9-893c-10872c8ef0a1", username: "@Jim", points: 1383 },
  { id: "493687bf-032e-49a0-801c-7de0e77135f4", username: "@goatmatt999", points: 1160 },
];

describe("allTimePeople", () => {
  it("matches the rhozeland.com merge: points desc, then name, with @ stripped", () => {
    const people = allTimePeople(standings, history);
    expect(people.map((person) => [person.name, person.points])).toEqual([
      ["Stefann", 4025],
      ["Julien Thomas", 2625],
      ["Madi", 2100],
      ["mohadifo", 1960],
      ["Indoléstic", 1525],
      ["Jim", 1383],
      ["goatmatt999", 1160],
      ...["KAGE", "brandybelt@gmail.com"].sort((a, b) => a.localeCompare(b)).map((name) => [name, 1000]),
      ...["Akash George", "Melissa Cortese", "misR4"].sort((a, b) => a.localeCompare(b)).map((name) => [name, 0]),
    ]);
    expect(people.filter((person) => person.points === 1000).every((person) => person.historical === false)).toBe(true);
    expect(people[0].historical).toBe(true);
    expect(people[2]).toMatchObject({
      key: "account:m-c6ac7c",
      href: "/creator/m-c6ac7c",
      photo: "https://example.com/madi.jpg",
    });
    expect(people[0].href).toBeNull();
    expect(people[0].key).toBe("history:7e6abdc4-c742-43da-90ed-781c5db06115");
  });
});

describe("mergeAppStandings", () => {
  it("keeps a rhozeland.com ranking when the same name also earned app credits", () => {
    const merged = mergeAppStandings(allTimePeople(standings, history), [
      {
        user_id: "app-madi",
        display_name: "@Madi",
        username: "madi",
        avatar_url: null,
        points: 9000,
      },
      {
        user_id: "app-nova",
        display_name: "Nova",
        username: "nova",
        avatar_url: "https://example.com/nova.jpg",
        points: 1800,
      },
    ]);

    const madi = merged.filter((person) => person.name === "Madi");
    expect(madi).toHaveLength(1);
    expect(madi[0].points).toBe(2100);
    expect(madi[0].key).toBe("account:m-c6ac7c");

    const nova = merged.find((person) => person.name === "Nova");
    expect(nova).toMatchObject({
      key: "app:app-nova",
      href: "/profiles/app-nova",
      points: 1800,
      photo: "https://example.com/nova.jpg",
    });
    const names = merged.map((person) => person.name);
    expect(names.indexOf("mohadifo")).toBeLessThan(names.indexOf("Nova"));
    expect(names.indexOf("Nova")).toBeLessThan(names.indexOf("Indoléstic"));
  });

  it("ignores non-positive app totals and duplicate user ids", () => {
    const merged = mergeAppStandings(allTimePeople([], []), [
      { user_id: "a", display_name: "Ada", username: null, avatar_url: null, points: 0 },
      { user_id: "b", display_name: "Bea", username: null, avatar_url: null, points: 12 },
      { user_id: "b", display_name: "Bea Again", username: null, avatar_url: null, points: 40 },
    ]);
    expect(merged.map((person) => person.name)).toEqual(["Bea"]);
    expect(merged[0].points).toBe(12);
  });
});

describe("leaderboardHref", () => {
  it("sends rhozeland.com profiles to rhozeland.com and keeps app profiles in-app", () => {
    expect(leaderboardHref("/creator/m-c6ac7c")).toBe("https://rhozeland.com/creator/m-c6ac7c");
    expect(leaderboardHref("/profiles/app-nova")).toBe("/profiles/app-nova");
    expect(leaderboardHref(null)).toBeNull();
  });
});
