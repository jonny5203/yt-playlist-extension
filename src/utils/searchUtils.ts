/**
 * Removes diacritics from a string and converts it to lowercase
 * This is used for diacritic-insensitive search
 * @param str The string to normalize
 * @returns The normalized string
 */
export function removeDiacritics(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Handle special cases that NFD doesn't cover
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

/**
 * Checks if a string contains a search term, ignoring diacritics
 * @param text The text to search in
 * @param searchTerm The term to search for
 * @returns True if the text contains the search term, false otherwise
 */
export function diacriticInsensitiveIncludes(text: string, searchTerm: string): boolean {
  const normalizedText = removeDiacritics(text);
  const normalizedSearchTerm = removeDiacritics(searchTerm);
  return normalizedText.includes(normalizedSearchTerm);
}