# Intake contract: identity before arithmetic

Use this preflight only for a logged transcode batch with one proxy file per original and a complete source inventory. The proxy ID is stable across every cut. A reel tag is a search hint, not a unique file name. Keep the full asset ID separately. Do not infer the contract from how many clips you see.

Ask the assistant editor for a manifest of original ID, exact reel tag, source start label and frame count. For each edit obtain proxy ID, exact reel tag, source start label and consumed frames. Use source, not sequence, timecode. Tags are case sensitive. Every record must share the stated cadence. Count a repeated proxy as one unknown; intersect all its cuts.

Stop if proxies were split or concatenated, the inventory is incomplete, a timecode resets inside an asset, rates differ, or an edit is retimed. Request the transcode log or a normalized source export. No rule here establishes visual identity, and no manifest should trigger a write to an edit.
