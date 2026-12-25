import { describe, expect, it } from "vitest";
import { inferBilling, inferGigType } from "../scripts/lib/gig-utils";

// Venue names as Songkick writes them.
describe("inferGigType", () => {
  it.each([
    ["arena", "Madison Square Garden"], ["arena", "3Arena"], ["arena", "Papp László Budapest Sportaréna"],
    ["arena", "The O2"], ["arena", "Red Rocks Amphitheatre"], ["arena", "The Warehouse Project - Store Street"],
    ["arena", "Hordern Pavilion"], ["arena", "Cow Palace"], ["arena", "Flanders Expo"], ["arena", "Ziggo Dome"],
    ["arena", "Auckland Domain"], ["arena", "Flemington Racecourse"], ["arena", "Parc Jean-Drapeau"],
    ["stadium", "Allianz Stadium"], ["stadium", "PETCO Park"], ["stadium", "Stade de France"],
    ["festival", "Movement Festival (DEMF)"],
    ["club", "Hï Ibiza"], ["club", "O2 Academy Brixton"], ["club", "O2 Forum Kentish Town"],
    ["club", "Forum Melbourne"], ["club", "Barter (garden)"], ["club", "Soho Garden Meydan"],
    ["club", "Space Park"], ["club", "Shady Park"], ["club", "Stadium Live Club"], ["club", "Brighton Dome"],
    ["club", "Domaine Nightclub Atlanta"], ["club", "The Underground"], ["club", "Encore Beach Club, Wynn Las Vegas"],
  ])("%s: %s", (type, venue) => {
    expect(inferGigType("", venue)).toBe(type);
  });

  it("calls a long bill outdoors a festival, but not one in a club", () => {
    expect(inferGigType("", "Heaton Park", 100)).toBe("festival");
    expect(inferGigType("", "Hï Ibiza", 58)).toBe("club");
    expect(inferGigType("", "Depot Mayfield", 24)).toBe("arena");
  });
});

describe("inferBilling", () => {
  it("takes the first act of a concert as headliner", () => {
    expect(inferBilling("concert", ["Dom Dolla", "Tiga", "Fcukers"], 1, 0)).toBe("headliner");
    expect(inferBilling("concert", ["Dom Dolla"], 1, 0)).toBe("headliner");
  });
  it("says support only for acts left out of the billed names", () => {
    const bill = ["The Aston Shuffle", "Just A Gent", "Dom Dolla", "Strangeways"];
    expect(inferBilling("concert", bill, 3, 1)).toBe("support");
    // John Summit and Dom Dolla shared this bill.
    expect(inferBilling("concert", ["John Summit", "Dom Dolla"], 2, 1)).toBeNull();
    expect(inferBilling("concert", bill, 3, null)).toBeNull();
  });
  it("gives no billing when the order carries none", () => {
    expect(inferBilling("concert", ["Andres Campo", "Anfisa Letyago", "Dimmish", "Dom Dolla"], 1, 3)).toBeNull();
    expect(inferBilling("festival", ["Lana Del Rey", "Shakira"], 1, null)).toBeNull();
    expect(inferBilling("concert", ["Tiga"], null, 0)).toBeNull();
  });
});
