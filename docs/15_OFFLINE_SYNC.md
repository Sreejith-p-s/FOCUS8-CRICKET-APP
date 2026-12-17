# Offline Sync - Future Capability

## MVP Decision
MVP can be online-first. However, the event-driven model should support offline scoring later.

## Offline Design
```txt
Scorer records events locally
  -> Events get temporary client IDs
  -> Network comes back
  -> Events sync in sequence
  -> Server validates and persists
  -> Match state recalculates
```

## Required Future Fields
- `clientEventId`
- `clientSequenceNumber`
- `deviceId`
- `createdOfflineAt`
- `syncedAt`

## Conflict Strategy
- Server sequence is authoritative.
- If event sequence conflicts, scorer must resolve.
- Do not silently overwrite score.

## Why Ball Events Help
Because each delivery is an event, the app can queue events offline and replay them later.
