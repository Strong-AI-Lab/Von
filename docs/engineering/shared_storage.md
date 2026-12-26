# Shared database and file storage

This contract applies when several application processes use the same logical
MongoDB database and file store. Give independently managed databases distinct
home IDs and use [federation](knowledge_federation_pilot.md) for authorised
exchange. A home ID identifies a storage pair. It grants no user or peer access.

## Prepare the pair

1. Stop every writer, including background jobs. Snapshot both stores together.
   Inventory the clients and their storage support. Exclude older clients and
   direct writers through database and file permissions before enabling sharing.
   A program that predates the check can ignore the marker. Use a separate
   service account for each approved release and revoke obsolete access.
2. Use a transaction-capable MongoDB replica set or sharded cluster. Select one
   new random UUID per home in canonical lower-case form. Set
   `VON_SHARED_HOME_ID` to it on every instance. Configure the database name,
   connection, file backend and root or bucket prefix explicitly. A common
   filename or directory path on different machines proves nothing about the
   underlying storage.
3. Through the storage administrator, place the UUID as **exact ASCII bytes**
   at object key `von-system/shared-home` beneath the configured prefix.
   Omit quotes, whitespace and trailing newline. Every failover route must see
   the same object. Protect the marker against application writes. For a mounted
   filesystem require same-directory atomic rename and coherent access on
   both hosts. Separate local copies are unsafe.
4. Provision this single record in the database's `von_storage_contract`
   collection, substituting the same UUID. Allow application accounts to read
   this collection and reserve changes for administrators.

```json
{
  "_id": "shared",
  "home_id": "<home UUID>",
  "writer_version": 3,
  "transcript_format": "indexed_messages.v1",
  "file_format": "attributes.v1"
}
```

Writer version 3 identifies the storage contract independently of application
release numbering. It covers reading embedded and indexed histories, preserving
indexed storage during append, and retrieving registered, checksummed files.
It does not certify every application operation or migrate existing data.
Audit unverified legacy files before enabling sharing. Resolve split histories
and unknown formats separately. Never discard a competing history automatically.

## Verify and recover

The database accessor checks the contract on first connection and when a new
client or binding is selected. A configured shared web instance checks before
application startup work. Either marker mismatch, a missing binding, an unknown
version or field, unreadable metadata or an unsupported topology blocks access.
An unmarked database with no shared binding retains single-store operation.
There is no automatic enrolment. A running client caches the result. Drain and
restart all clients after changing a contract, route, mount or backend.

On disposable copies, verify the following before enabling persistent writers.

- Start each version independently and together. Change the writer version,
  point one reader at a different root and remove the binding in separate runs.
  Each mismatch must block database access before application writes.
- Upload different documents with the same name through both clients. Reopen
  from the other client after restart, compare SHA-256 and size, then test a
  different actor and a missing ID. Replace bytes with equally long test data
  and confirm retrieval reports an integrity failure. Test transport failover
  and interrupted writes on the actual storage provider.
- Exercise simultaneous turns, conversion, duplicate delivery, large pages
  and revoked access. Test unrelated homes with colliding local identifiers.
  Check every required operation before approving the release pair.

On failure, stop new writers and restore the last compatible release and
routing. Preserve both stores and any new turns or files for reconciliation.
Retain the markers while repairing the pairing. Do not downgrade an indexed
database to an embedded-only writer.

## Check transcript search before conversion

The converting writer must provision the unique (session, position) index
and the text index on `conversation_transcript_messages.search_segment.text`
before enabling indexed writes. Keep the title and embedded-body text index on
`chat_history`. The transcript format marker alone cannot demonstrate search
compatibility. Verify both reader builds independently.

With a synthetic owner and invitee, put a distinct phrase in each of three
turns, one before conversion and one from each writer afterwards. Reopen in
a fresh signed session and use conversation search in lexical mode. Expect one
conversation per matching phrase and the correct message ID and history
position. The search projection deliberately covers only the first 5,000
characters of each visible user or assistant message. Check that a superseded
phrase, tool output and debug data return no matches. Never rebuild embedded
arrays from a converted parent.

Accept an invitation to just one session. Compare both results and retrieval
counts for a phrase in another session with a missing phrase. Repeat from
Personal, another organisation, and after revocation. A summary without the
owner's matching workspace namespace cannot establish the grant. Treat
unavailable retrieval or incomplete coverage as inconclusive when checking
absence.

For isolated integration tests set `VON_TRANSCRIPT_TEST_MONGO_URI` to a
disposable loopback replica set. The real text-index test creates and removes
its own randomly named test database. Run
`pdm run pytest -q tests/backend/test_indexed_transcript_search.py`.

## Organisation moves on shared storage

Versions 2 and 3 require atomic conversation and invitation changes. A version 1
writer can create an invitation in the old workspace after a move commits.
Stop all writers before upgrading the marker. Audit existing invitations
against the current owner, namespace and membership. Reconcile duplicates,
stale grants and ambiguous owners before restarting. Block version 1 clients
and any clients that ignore the marker. Both the previous and an unknown
future version must fail startup. No live data is migrated by this check.

Only an owner in the source workspace who belongs to the destination can
move the conversation. Accepted collaborators must still belong to both
organisations to retain access. Pending invitations expire. Invite those
recipients again from the destination. A move invalidates old indexing state.
A client receiving an unconfirmed outcome should reread the conversation
and its grants before retrying. A shared stream closes on audience change.

Conversation access does not carry a grant to the author's attached files.
Keep the registered file and its permissions at the source. Do not copy
private replies or file contents into the transcript to make a move work.
Undo must recheck the original authority. A file requiring a new audience
needs a separate explicit grant.

These guarantees require a marked database and configured shared home.
Unmarked standalone stores retain their existing behaviour. For rollback
stop every writer, preserve all new content and audit grants changed since
the snapshot. Restore matching stores and compatible readers together.
Never lower a marker while a writer is running.

## Private federation and cache checks

Version 3 also requires readers that verify private replicas at the origin.
The version 2 reader could serve a withdrawn preview until the lease expired.
Drain all readers and writers before any change. Keep older clients out by
service permissions as well as the marker. Use a compatible source and
receiver with an authenticated content route in each direction.

A shared reader rechecks the selected projection at the source, local
membership and replica generation before returning private search results.
An unavailable or changed origin withholds the whole private slice until
a successful check or resynchronisation. Public records retain the ordinary
freshness label. This conservative check scans the configured slice and is
intended for bounded subscriptions. Budget for its latency and cost.

Mapping the owner alone does not carry their organisation conversations
into Personal. Admit and map the source organisation explicitly. Exclude
trashed conversations and files whose access conditions cannot be represented
by a single audience. HTTP responses from the shared conversation blueprint
are private and must not be stored. An already delivered or deliberately
materialised copy cannot be recalled by changing the cache policy.
