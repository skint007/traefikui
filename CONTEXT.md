# TraefikUI

Manages Traefik config files and shows live Traefik state across several machines from one UI.

## Language

**Instance**:
One Traefik installation that TraefikUI manages, either the local one or a remote one.
_Avoid_: node, host

**Server**:
A remote Instance registered in the shared list and reached through its Agent.
_Avoid_: target, remote

**Agent**:
TraefikUI running beside a remote Traefik, exposing that Instance to the Master.

**Master**:
The TraefikUI that has the UI, users and Server list.

**Resource**:
A router, service or middleware that Traefik reports as active.

**Config file**:
A YAML file in an Instance's Traefik config directory. Changing it changes live routing.

**Template**:
A YAML file with `{{variable}}` placeholders, stored on the Master and used to create Config files.

**Document**:
A Config file or Template that is open for editing. It keeps the Instance and path it was opened from.

**Draft**:
The edited text of a Document, before it is saved.
