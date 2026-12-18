# Instagram DM Draft Assistant

[Türkçe](README.tr.md)

The assistant grouped incoming Turkish messages into conversations, looked up the relevant product or store policy, and prepared a draft for a staff member to review.

~~~mermaid
flowchart LR
    A["Incoming conversation"] --> B["Message queue and recent context"]
    B --> C["Question intent and source matching"]
    C --> D["Draft and source evidence"]
    D --> E["Staff review in the desktop panel"]
~~~

## How staff used it

1. Open the conversation in the local desktop panel.
2. Review the proposed reply, its sources, and any questions flagged for attention.
3. Edit or copy the text, or take over the conversation and answer through the existing Instagram inbox.

The original cloud component could receive messages independently of the desktop panel. The language model could assist with classification. Product, price and stock claims relied on catalog records and their timestamps.

## Code to read

| Source | Responsibility |
| --- | --- |
| [Message queue](src/message-queue.mjs) | Groups message fragments and tracks whether a staff member took over the conversation. |
| [Draft engine](src/draft-core.mjs) | Matches the question to product records and approved information, then composes the draft. |
| [Product facts](src/product-facts.mjs) | Decides which product facts are supported by the available record. |
| [Reply coverage](src/reply-coverage.mjs) | Checks whether the proposed reply addresses the customer's question. |
| [Draft state](src/draft-state.mjs) | Distinguishes ready, partial, held and stale drafts. |

## Known limitation

The current multi-link logic can return stock and price for a restock-only question. The reply coverage and draft presentation should reflect that missing topic.


