# Spécification de sécurité Firestore — MEDJ-COM

## Invariants de données

1. **Isolation des PII (`/users/{userId}`)**: Aucun utilisateur ne peut lire ou lister le document `/users/{userId}` d'un autre utilisateur. L'e-mail et le numéro de téléphone (`phoneNumber`) y sont strictement isolés au propriétaire (`request.auth.uid == userId`).
2. **Annuaire public sans PII (`/directory/{userId}`)**: Contient uniquement le nom affiché, l'avatar éventuel, la bio, `hasPhone` (booléen), `phoneHash` (empreinte SHA-256 non réversible pour recherche par numéro exact) et `isDiscoverable`. Aucune adresse e-mail ni numéro de téléphone en clair n'est stocké dans `/directory`.
3. **Appartenance aux conversations (`/conversations/{conversationId}`)**: Un utilisateur ne peut lire, lister ou modifier une conversation que si son `uid` figure dans `participantIds` (liste bornée entre 1 et 25 membres). Les listes d'accusés `lastMessageDeliveredTo` et `lastMessageReadBy` sont également bornées à 25 UIDs.
4. **Master Gate sur les messages (`/conversations/{conversationId}/messages/{messageId}`)**: L'accès en lecture, création, modification ou suppression d'un message vérifie via `get()` que la conversation parente existe et que `request.auth.uid` fait partie de ses `participantIds`. Les pièces jointes sont strictement bornées (`attachmentData` <= 420 Ko), et les accusés (`deliveredTo`, `readBy`) ne peuvent qu'ajouter le UID de l'utilisateur courant.
5. **Intégrité d'auteur et horodatage serveur**: `senderId` et `createdBy` doivent correspondre strictement à `request.auth.uid` à la création et sont immuables. `createdAt` et `updatedAt` doivent valoir `request.time`.
6. **Liste de blocage privée (`/users/{userId}/blocked/{blockedUid}`)**: Strictement réservée au propriétaire (`isOwner(userId)`). Lorsqu'un contact est bloqué dans une conversation directe (`type == 'direct'`), la création de nouveaux messages et le lancement d'appels audio/vidéo sont rejetés côté serveur pour les deux participants.

## Les 12 charges malveillantes (« Dirty Dozen ») devant échouer avec PERMISSION_DENIED

1. **PII Leak (Get autre utilisateur)**: Lire `/users/victim_uid` en étant connecté comme `attacker_uid`.
2. **PII Scraping (List users)**: Lister `/users` pour récupérer les adresses e-mail.
3. **Usurpation d'identité sur profil**: Créer `/directory/victim_uid` avec `uid: "victim_uid"` en tant que `attacker_uid`.
4. **Shadow Field Injection**: Créer `/conversations/conv1` avec un champ non autorisé `isOfficial: true`.
5. **Conversation Hijack (Liste non filtrée)**: Lister `/conversations` sans filtre `participantIds` contenant `request.auth.uid`.
6. **ID Poisoning**: Créer `/conversations/abc$invalid_id_with_special_chars` ou un ID > 128 caractères.
7. **Unbounded Array / DoS**: Créer `/conversations/conv2` avec `participantIds` contenant plus de 25 UIDs.
8. **Message Spoofing (Usurpation d'expéditeur)**: Créer un message dans `/conversations/conv1/messages/msg1` avec `senderId: "other_user"`.
9. **Unauthorized Message Read**: Lire `/conversations/conv1/messages/msg1` sans être dans `participantIds` de `conv1`.
10. **Message Tampering by Non-Author**: Modifier le `text` d'un message envoyé par un autre participant.
11. **Timestamp Forgery**: Créer un message avec `createdAt` antidaté dans le passé (différent de `request.time`).
12. **Unverified Email Bypass**: Effectuer une écriture avec `request.auth.token.email_verified == false`.
