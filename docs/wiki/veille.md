---
titre: La veille
resume: Le bouton « Traiter les retours », de l'interface jusqu'à l'agent lancé sur le poste du code.
groupe: Les agents
ordre: 100
alias: [la veille, vaevia watch, Traiter les retours]
---
Un membre clique « Traiter les retours » dans l'interface. Sur le poste du code, [`vaevia watch`](#commandes--watch) prend la demande et lance l'agent que le développeur a choisi. ^[cli/veille.ts:1-7]

## Le chemin d'une demande

```mermaid
sequenceDiagram
  participant E as Interface
  participant S as Serveur
  participant V as vaevia watch
  participant A as Agent
  E->>S: créer la demande
  V->>S: une demande ? (toutes les 5 s)
  S-->>V: oui
  V->>S: prendre
  V->>A: lancer
  loop toutes les 15 s
    V->>S: battement + fin de la sortie
    S-->>V: annulée ou non
  end
  A-->>V: code de sortie
  V->>S: terminer + résumé
```

Il n'y a qu'une demande active par projet. C'est la base qui le garantit, par un index unique : deux clics au même instant ne donnent pas deux agents. ^[serveur/src/base.ts:154-155; serveur/src/demandes.ts:76-79]

| Il ne se passe plus rien | Le serveur conclut |
|---|---|
| Une demande prise, sans battement depuis 120 s | échouée, « veilleur perdu » |
| Une demande en attente depuis 24 h | annulée |

Ces délais sont appliqués quand quelqu'un lit ou écrit une demande du projet, pas par une minuterie. ^[serveur/src/demandes.ts:13-16; serveur/src/demandes.ts:34-36; serveur/src/demandes.ts:114-127]

## Ce qui protège le poste du développeur

- **La commande ne vient jamais du dépôt.** Elle est tapée par le développeur et gardée dans son dossier personnel. Dans `.outil.json`, un commit suffirait à faire lancer n'importe quoi à chaque clic. ^[cli/veille.ts:9-12]
- **Rien de ce que tape le demandeur n'arrive à l'agent.** Il choisit au plus un nom de profil, parmi ceux que le poste annonce. ^[serveur/src/demandes.ts:174-177]
- **Les jetons sont masqués** dans la sortie envoyée au serveur, avant toute coupe : couper d'abord pourrait séparer un jeton de son préfixe et le laisser passer. ^[cli/veille.ts:124-133]
- **Le dépôt est comparé avant et après.** Un commit, une branche ou un stash apparu pendant le traitement met une alerte en tête du résumé. ^[cli/veille.ts:42-48; cli/veille.ts:157-195]

La dernière protection a une limite connue : un push vers une adresse, d'un commit déjà présent, ne laisse aucune trace locale. Seule la liste noire de la commande l'empêche. ^[cli/veille.ts:162-163]

## Quand personne n'est devant l'écran

L'agent lancé ainsi lit et répond aux [retours](retours.md), modifie les fichiers et publie. Il n'a droit à aucune commande Git et ne touche pas aux [tickets](tickets.md). Ses modifications restent dans la copie de travail, à relire avant de commiter. ^[cli/veille.ts:40-41]

Son jeton est celui du poste : voir [brancher un poste](appairage.md).
