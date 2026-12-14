/**
 * Apps Script entry points.
 *
 * Every `export function` in this file becomes a top-level function in the
 * pushed Code.js (see scripts/build.mjs), so it shows up in the Apps Script
 * editor's "Run" dropdown and can be used by triggers / the Web App. Keep
 * this file thin: only one-line wrappers around the jobs.
 */
import { handleApiRequest } from './jobs/api';
import { runProcessNewMail } from './jobs/processMail';
import { runDailyDigest } from './jobs/summaries';
import {
  runDryRunLast20,
  runGoLive,
  runLabelForwardedMail,
  runListSuggestions,
  runPause,
  runPreviewRecentEmails,
  runPreviewSummary,
  runResetProcessedLabels,
  runRotateApiToken,
  runSetup,
  runSetupApi,
  runShowStatus,
  runTestAi,
  runTestLabeling,
} from './jobs/tools';
import { jsonOutput } from './gas/http';

// ----------------------------------------------------------- Web App (API)

/** API endpoint: POST a JSON ApiRequest (see shared/src/index.ts). */
export function doPost(e: GoogleAppsScript.Events.DoPost): GoogleAppsScript.Content.TextOutput {
  return jsonOutput(handleApiRequest(e && e.postData ? e.postData.contents : ''));
}

/** Opening the Web App URL in a browser just confirms it's running. No data, no token needed. */
export function doGet(): GoogleAppsScript.Content.TextOutput {
  return jsonOutput({ ok: true, data: { app: 'MailMind', message: 'API is running. Apps use POST with a token.' } });
}

// ---------------------------------------------------------------- triggers

/** The 15-minute job. Respects the dryRun setting. */
export function processNewMail(): void {
  runProcessNewMail();
}

/** The daily (≈08:00 IST) job: catch up, build and save the digest, tidy old data. */
export function dailyDigest(): void {
  runDailyDigest();
}

// ------------------------------------------------------------ editor tools

/** Run once after the first push: creates labels and records the scan start time. */
export function setup(): void {
  runSetup();
}

/** Phase 2: checks the AI key with one tiny request. */
export function testAi(): void {
  runTestAi();
}

/** Phase 2: full pipeline on your 20 newest emails, writing nothing. */
export function dryRunLast20(): void {
  runDryRunLast20();
}

/** Turn on real calendar writes, the 15-minute schedule and the daily digest. */
export function goLive(): void {
  runGoLive();
}

/** Stop both schedules and go back to dry-run. */
export function pause(): void {
  runPause();
}

/** Phase 3: create the API token and data sheet. */
export function setupApi(): void {
  runSetupApi();
}

/** Replace the API token (if it leaked). */
export function rotateApiToken(): void {
  runRotateApiToken();
}

/** Logs the last-24-hours summary as text. */
export function previewSummary(): void {
  runPreviewSummary();
}

/** Labels all existing mail forwarded from your college account (settings.forwardedFrom). */
export function labelForwardedMail(): void {
  runLabelForwardedMail();
}

/** Logs suggested (medium-confidence) events waiting for your decision. */
export function listSuggestions(): void {
  runListSuggestions();
}

/** Logs what the filters + cleaner do with your 20 newest emails (no AI). */
export function previewRecentEmails(): void {
  runPreviewRecentEmails();
}

/** Labels your 3 newest inbox emails, to check labeling works. */
export function testLabeling(): void {
  runTestLabeling();
}

/** Removes the MailMind/Processed label from all mail. */
export function resetProcessedLabels(): void {
  runResetProcessedLabels();
}

/** Logs mailbox, settings, triggers and the last status of every job. */
export function showStatus(): void {
  runShowStatus();
}
