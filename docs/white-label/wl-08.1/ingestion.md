# Input and job lifecycle

The tenant web route accepts uploaded photos, supported MP4 files, a caption, or a supported HTTPS reference. Telegram downloads only merchant-supplied files from the official Bot API. Reference links are preserved for Facebook, fb.watch, Instagram and TikTok. The server does not dereference them. No authorized social retrieval connector was available. A link alone requests a local photo, screenshot, video or caption. Never request a social login.

The browser persists text and completed upload IDs in session storage for the current actor, store and tab. A submit includes permission to process. The source fingerprint uses trimmed caption, reference and ordered file digests within the store and initiating actor. A repeated submission opens the earlier job. A matching name or media can surface a product for comparison. The merchant may open the editor, selectively copy name, price or description, create a separate copy, or discard the import. Existing saves use the editor revision guard. No background worker updates live listings.

| State | Recovery |
|---|---|
| queued, processing | Leave and return through Recent imports. A worker claims an eight-minute lease and verifies the actor |
| clarify | Supply missing price or media. Reference-only jobs make no provider call |
| review | Check product grouping and values. Select media for each item before creating a draft |
| busy, budget | Source remains available. Retry after capacity returns or enter manually |
| failed | Check permissions, provider health and usage. Explicit retries may incur another charge |
| manual | Use uploaded media in a blank suggestion without another provider call |
| completed | Existing item slots reopen their product. Remaining items can be saved individually |
| cancelled | No new draft is allowed. Delete the private source if needed |

Only pre-dispatch failures automatically back off, subject to the retry limit. If a worker disappears after a usage reservation, the next worker marks the expired lease uncertain and avoids automatically resending. Resolve ambiguous billing with the provider before retry. Cancellation prevents saving late results. A request already transmitted can still cost money. A regenerated description replaces that suggestion only. The original source is unchanged.
