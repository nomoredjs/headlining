// Country names as Songkick prints them ("US", "Korea, Republic Of"), plus the long forms used in
// artist origins. Anything after a comma is ignored.

export type Continent = "Africa" | "Asia" | "Europe" | "North America" | "Oceania" | "South America";

const COUNTRIES: Record<Continent, string> = {
  Africa: `Algeria, Angola, Benin, Botswana, Burkina Faso, Burundi, Cameroon, Cape Verde, Cabo Verde, Chad, Congo,
    Democratic Republic of the Congo, Djibouti, Egypt, Eritrea, Eswatini, Swaziland, Ethiopia, Gabon, Gambia, Ghana, Guinea,
    Cote d'Ivoire, Ivory Coast, Kenya, Lesotho, Liberia, Libya, Madagascar, Malawi, Mali, Mauritania, Mauritius, Morocco,
    Mozambique, Namibia, Niger, Nigeria, Reunion, Rwanda, Senegal, Seychelles, Sierra Leone, Somalia, South Africa, Sudan,
    Tanzania, Togo, Tunisia, Uganda, Zambia, Zimbabwe`,
  Asia: `Afghanistan, Armenia, Azerbaijan, Bahrain, Bangladesh, Bhutan, Brunei, Cambodia, China, Georgia, Hong Kong, India,
    Indonesia, Iran, Iraq, Israel, Japan, Jordan, Kazakhstan, Kuwait, Kyrgyzstan, Laos, Lebanon, Macau, Macao, Malaysia,
    Maldives, Mongolia, Myanmar, Nepal, North Korea, Oman, Pakistan, Palestine, Philippines, Qatar, Saudi Arabia, Singapore,
    South Korea, Korea, Republic of Korea, Sri Lanka, Syria, Taiwan, Tajikistan, Thailand, Turkmenistan,
    United Arab Emirates, UAE, Uzbekistan, Vietnam, Viet Nam, Yemen`,
  Europe: `Albania, Andorra, Austria, Belarus, Belgium, Bosnia and Herzegovina, Bulgaria, Croatia, Cyprus, Czech Republic,
    Czechia, Denmark, England, Estonia, Faroe Islands, Finland, France, Germany, Gibraltar, Greece, Guernsey, Hungary,
    Iceland, Ireland, Isle of Man, Italy, Jersey, Kosovo, Latvia, Liechtenstein, Lithuania, Luxembourg, Macedonia,
    North Macedonia, Malta, Moldova, Monaco, Montenegro, Netherlands, The Netherlands, Northern Ireland, Norway, Poland,
    Portugal, Romania, Russia, Russian Federation, San Marino, Scotland, Serbia, Slovakia, Slovenia, Spain, Sweden,
    Switzerland, Turkey, Turkiye, UK, United Kingdom, Ukraine, Vatican City, Wales`,
  "North America": `Anguilla, Antigua and Barbuda, Aruba, Bahamas, The Bahamas, Barbados, Belize, Bermuda,
    British Virgin Islands, Canada, Cayman Islands, Costa Rica, Cuba, Curacao, Dominica, Dominican Republic, El Salvador,
    Greenland, Grenada, Guadeloupe, Guatemala, Haiti, Honduras, Jamaica, Martinique, Mexico, Netherlands Antilles,
    Nicaragua, Panama, Puerto Rico, Saint Lucia, Sint Maarten, Saint Martin, Trinidad and Tobago,
    Turks and Caicos Islands, US, USA, United States, United States of America, US Virgin Islands`,
  Oceania: `Australia, Fiji, French Polynesia, Guam, New Caledonia, New Zealand, Papua New Guinea, Samoa, Tonga, Vanuatu`,
  "South America": `Argentina, Bolivia, Brazil, Chile, Colombia, Ecuador, French Guiana, Guyana, Paraguay, Peru, Suriname,
    Uruguay, Venezuela`,
};

const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f.]/g, "").replace(/’/g, "'").toLowerCase().trim();

const LOOKUP = new Map(
  (Object.entries(COUNTRIES) as [Continent, string][]).flatMap(([continent, names]) =>
    names.split(",").map((n) => [fold(n.replace(/\s+/g, " ")), continent] as const)),
);

export const continentOf = (country: string | null | undefined): Continent | null =>
  (country && LOOKUP.get(fold(country.split(",")[0]))) || null;

/** Reads origins like "UK", "Melbourne, Australia" and "Chile/Germany" (the current base comes last). */
export const continentOfOrigin = (origin: string | null | undefined): Continent | null =>
  continentOf(origin?.split(/[,/]/).pop());
