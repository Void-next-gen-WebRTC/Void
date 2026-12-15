# Fiche de révision — Vocabulaire BDD relationnelle (CP7)

> À réviser plusieurs fois avant l'oral, pas à lire pendant. Chaque terme est expliqué
> avec un exemple pris directement dans le modèle Void, pour que ça reste concret.

---

## Cardinalité

Deux chiffres : **minimum, maximum**. Ils disent combien de fois UNE occurrence d'une
entité peut participer à une relation.

- **Minimum** : `0` si la participation est facultative ("peut..."), `1` si elle est
  obligatoire ("doit...", "a toujours...").
- **Maximum** : `1` si c'est une seule fois, `N` si c'est plusieurs fois.

**Truc pour ne pas bloquer** : dès que la phrase contient "peut", le minimum est 0.
Dès qu'elle contient "doit"/"a toujours", le minimum est 1.

| Exemple Void | Cardinalité | Pourquoi |
|---|---|---|
| USER → SERVER (owner) | 0,N | "un user **peut** posséder 0 à N serveurs" |
| SERVER → USER (owner) | 1,1 | "un serveur **a toujours** exactement un propriétaire" |

---

## 1,N (« un-à-plusieurs »)

Une occurrence du côté "1" peut être liée à **plusieurs** occurrences de l'autre côté,
mais chaque occurrence de l'autre côté n'a qu'**une seule** occurrence du côté "1".

**Exemple Void** : un SERVER contient plusieurs SERVER_CHANNEL, mais chaque
SERVER_CHANNEL appartient à un seul SERVER. Concrètement : la table
`server_channels` a une colonne `server_id` (clé étrangère) — c'est toujours le
côté "plusieurs" qui porte la clé étrangère vers le côté "un".

---

## N:M (« plusieurs-à-plusieurs »)

Les deux côtés peuvent avoir plusieurs occurrences en face d'eux.

**Exemple Void** : un USER peut rejoindre plusieurs SERVER (en tant que membre), un
SERVER peut avoir plusieurs USER membres.

**Comment ça se traduit en tables (MCD → MLD)** : impossible de mettre la clé
étrangère d'un seul côté (il en faudrait plusieurs, ce qui est interdit en
relationnel). Solution : une **table de jointure** avec les deux clés comme clé
primaire composite — `server_members (server_id, user_pk)`.

---

## Clé primaire (PK) / Clé étrangère (FK)

- **Clé primaire** : identifie une ligne de façon unique dans SA PROPRE table
  (`users.id`).
- **Clé étrangère** : une colonne qui pointe vers la clé primaire (ou une colonne
  unique) d'une AUTRE table, pour représenter une relation
  (`friend_requests.from_user_id → users.id`).

**Clé primaire composite** : une clé primaire faite de PLUSIEURS colonnes ensemble
(utile pour résoudre un N:M) — `server_members (server_id, user_pk)` : aucune des
deux colonnes n'est unique seule, mais la PAIRE l'est (un user ne peut rejoindre le
même serveur qu'une fois).

---

## Dépendance transitive (3NF)

Une colonne qui dépend d'une AUTRE colonne non-clé, au lieu de dépendre directement
de la clé primaire.

**Exemple de violation (pas le cas dans Void)** : si `friend_requests` contenait
aussi `from_username`, ce serait un problème : `from_username` ne dépend pas de
`id` (la clé), il dépend de `from_user_id`. Chaîne : `id → from_user_id →
from_username`. Problème concret : si l'utilisateur change de username, il
faudrait mettre à jour toutes les lignes où il apparaît → incohérence.

**Pourquoi Void respecte la 3NF** : la table ne stocke QUE des références
(`from_user_id`, `to_user_id`), jamais de données recopiées de l'utilisateur
(pas de username, pas de display_name). Chaque colonne (`status`,
`created_at_ms`) dépend uniquement et directement de `id`.

---

## Les 3 formes normales, en une phrase chacune

- **1NF** : chaque colonne contient une seule valeur atomique (pas de liste dans
  une case).
- **2NF** : 1NF + si la clé est composite, chaque colonne dépend de la clé
  ENTIÈRE, pas d'une partie seulement.
- **3NF** : 2NF + aucune colonne ne dépend d'une autre colonne non-clé
  (pas de dépendance transitive).

---

## Phrase-type à utiliser à l'oral (remplace le jargon par du sens)

Au lieu de : *"USER SERVER c'est du 1N et aussi du N:M"*

Dire : *"Un utilisateur peut posséder plusieurs serveurs, mais un serveur n'a
qu'un seul propriétaire — donc côté 'possession' c'est un-à-plusieurs.
Indépendamment, un utilisateur peut aussi être membre de plusieurs serveurs, et un
serveur peut avoir plusieurs membres — donc côté 'appartenance' c'est
plusieurs-à-plusieurs, ce qui nécessite une table de jointure."*
