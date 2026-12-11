# Recall Pro — Paper 1 integration checkpoint

Preview: https://vrj0111.github.io/Lang-v8/recallpro-paper1-preview.html

## Scope
The original flashcard app and existing local storage remain separate from the new academic checklist. Existing text/image batches use schema 2. Academic batches use `paper1.academic.v1`. The private inbox routes both through the same authenticated owner-specific read workflow. The academic store is separate IndexedDB (recallpro-paper1-academic-v1); no flashcard archive rewrite is needed for checklist changes.

## Academic batch contract
```json
{
  "schema": "paper1.academic.v1",
  "batchId": "unique-audited-batch-id",
  "topics": [
    {
      "id": "stable-topic-id",
      "language": "English",
      "chapter": "Actual audited chapter",
      "topic": "Actual audited topic",
      "source": "Exact source and location",
      "order": 1,
      "importance": "Unaudited",
      "notes": [],
      "pyqs": []
    }
  ]
}
```

The example is a schema illustration, not study content. Use English or Marathi. Importance values: Unaudited, Very Important, Important, Moderate, Low. Non-Unaudited importance requires importanceEvidence. For PYQs include paper (canonical exam/year/stage identifier), number (string), source (paper citation), stem (original wording), options (original ordered strings), keyStatus (unverified, provisional, official-final, withdrawn), answer (1-based original option number or null), keySource (required for assessed keys), explanation (optional). Preserve actual wording and source. Do not invent key evidence. No verified syllabus is prefilled.

Maximum 100 topics per batch, 150 questions per topic; cloud inbox payload is limited to 512 KiB. Keep smaller batches. Reuse stable topic IDs and question identity. A repeated batch ID is rejected. A duplicate normalized topic with a different ID or conflicting PYQ is blocked rather than overwritten. Existing notes append; completion and revision history stay intact. Status is changed in the checklist, not asserted by the content import.

## Testing
16 extracted academic logic checks passed (immutable input, original options, no fabricated progress, replay, normalized duplicates, conflicts, importance/key evidence, review intervals, history, calendar rollover). Inline JS syntax passed. No actual browser or physical-iPad execution for this academic increment. Prior text/image transfer was accepted on iPad, but this does not verify academic delivery. Original app files not modified. No paid services added.

## Next steps
Verify live preview and a real audited academic batch in the authenticated inbox; verify reload and device persistence. Add backup restore and safe correction workflow before relying on this as the sole copy of academic records. Current export is a full local backup file, restore UI is not implemented. Cross-device academic status synchronization and graphical revision calendar remain pending. Study content should be populated from verified subject projects.

## Producing rich flashcard batches

Deliver a schema 2 packet through the existing private inbox with a stable batchId, an optional batchName, a positive integer version (defaults to 1), the correct subjectType and folderPath, and rich set to true. Reuse each card's stable id. Send word, full meaning, trick and example as strings. Send confusionPairs, similarIdioms, synonyms and antonyms as arrays of objects with word and meaning. Use an empty confusionPairs array when no useful distinction applies. Optional examInfo and revisionNotes are strings. pyq, references, imageCredits and tags are string arrays.

For illustrations use illustration with data (a complete raster image data URL) and alt. For larger batches use imageReference with url, source, credit and alt. Supply an attributed Commons raster file or a direct HTTPS raster image URL with source, credit, alt and a license string. Prefer a clear scene illustrating the figurative meaning. For Sets 06–08 retain the existing idiom-master-813 through idiom-master-887 IDs. To issue an upgrade under the same cloud batch ID, increment payload.version. The inbox uses receipts in this device’s library to separate pending and imported versions. Confirm reuse rights before publishing artwork. URLs must return the image with CORS access. Preview stores original bytes up to 3 MiB per external file, with up to 25 downloads. The existing inbox has a 512 KiB payload limit. Chat display links and temporary attachment URLs are unsuitable as durable image references.

For deliberate corrections set the individual card's replace array to meaning, illustration, or both (as string elements). Otherwise existing definitions are enriched and additional pictures are retained. Preview checks the resulting cards and blocks incomplete batches marked rich. Saving an approved batch writes the previous library to the existing recovery slot in the same database transaction.
