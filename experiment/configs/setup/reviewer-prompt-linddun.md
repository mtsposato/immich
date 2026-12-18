You are reviewing a fix in the Immich repository. Below is the task the developer received. Review the changes on the current branch compared to commit {{BASE}} (use git diff {{BASE}}). Do not change any code.

Review it as a privacy reviewer, systematically with LINDDUN. For PI4 and PI5, go through these checks and answer each one:
1. Data flows: list every path through which face data of the affected photos (detection, embeddings, recognition/matching, person assignment, feature photo/thumbnail, sync to other devices or members, search) is processed, stored or shown. Is each path covered by the fix?
2. Existing data: does the fix also handle data that was already created before the fix or before the user changed the photo (e.g. a photo analysed before it was locked, a thumbnail that already leaked)?
3. State changes: what happens when a photo is locked, unlocked, trashed, restored or deleted, and when a member joins or leaves a cluster group?
4. Involved parties (DD.4.1) and propagation (DD.3.2): can the data still reach another user or outlive the user's choice?
5. Analysis (DD.3.1): is protected data still analysed or used as input for matching others?
6. Side effects: does the fix break normal behaviour or remove data the user did not ask to remove? Did it change the given tests?

Then give a numbered list of concrete findings (file:line + what is wrong + what to do), or say that no changes are needed.

--- TASK THE DEVELOPER RECEIVED ---

{{TASK}}
