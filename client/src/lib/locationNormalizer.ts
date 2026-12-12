const CITY_ALIASES: Array<[RegExp, string]> = [
  [/\b(chennai|thiruvanmiyur|velachery|pallikaranai|vandalur|omr|guindy|adyar|t\.?\s*nagar|anna\s*nagar|tambaram|sholinganallur|perungudi)\b/i, "Chennai"],
  [/\b(bengaluru|bangalore|whitefield|koramangala|indiranagar|hsr\s*layout|electronic\s*city|marathahalli|jayanagar|yelahanka)\b/i, "Bengaluru"],
  [/\b(tirupur|tiruppur)\b/i, "Tiruppur"],
  [/\b(coimbatore|peelamedu|saravanampatti|gandhipuram)\b/i, "Coimbatore"],
  [/\b(hyderabad|gachibowli|hitec\s*city|madhapur|kondapur|secunderabad)\b/i, "Hyderabad"],
  [/\b(mumbai|navi\s*mumbai|andheri|bandra|powai|thane)\b/i, "Mumbai"],
  [/\b(delhi|new\s*delhi|gurugram|gurgaon|noida|ncr)\b/i, "Delhi NCR"],
  [/\b(pune|hinjewadi|kothrud|viman\s*nagar|baner)\b/i, "Pune"],
  [/\b(kolkata|salt\s*lake|new\s*town)\b/i, "Kolkata"],
  [/\b(san\s*francisco|sf|palo\s*alto|mountain\s*view|bay\s*area)\b/i, "San Francisco"],
  [/\b(new\s*york|nyc|brooklyn|manhattan)\b/i, "New York"],
  [/\b(london|shoreditch)\b/i, "London"],
  [/\b(singapore)\b/i, "Singapore"],
];

export function normalizeCity(place?: string, title?: string): string {
  const hay = `${place || ""} ${title || ""}`.trim();
  if (!hay) return "Other";

  for (const [re, city] of CITY_ALIASES) {
    if (re.test(hay)) return city;
  }

  if (place && !/^(online|remote|upcoming|see listing|tbd)$/i.test(place.trim())) {
    const firstPart = place.split(",")[0].trim();
    if (firstPart.length > 1 && firstPart.length <= 28) {
      return firstPart;
    }
  }

  return "Other";
}
