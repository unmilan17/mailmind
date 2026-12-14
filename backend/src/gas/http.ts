/**
 * Turning API results into Apps Script Web App responses.
 * (Apps Script always answers HTTP 200; clients check the `ok` field.)
 */
export function jsonOutput(data: unknown): GoogleAppsScript.Content.TextOutput {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
