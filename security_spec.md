# Spécification de sécurité Firestore — Liaison

## Invariants de données

1. **Isolation des PII (`/users/{userId}`)**: Aucun utilisateur ne peut lire ou lister le document `/users/{userId}` d'un autre utilisateur. Seul le propriétaire (`request.auth.uid == userId`) peut le lire ou le modifier.
2. **Annuaire public sans PII (`/directory/{userId}`)**: Contient uniquement le nom affiché, l'avatar éventuel, la bio et `isDiscoverable`. Aucune adresse e-mail n'est stockée dans `/directory`.
3. **Appartenance aux conversations (`/conversations/{conversationId}`)**: Un utilisateur ne peut lire, lister ou modifier une conversation que si son `uid` figure dans `participantIds` (liste bornée entre 1 et 25 membres).
4. **Master Gate sur les messages (`/conversations/{conversationId}/messages/{messageId}`)**: L'accès en lecture, création, modification ou suppression d'un message vérifie via `get()` que la conversation parente existe et que `request.auth.uid` fait partie de ses `participantIds`.
5. **Intégrité d'auteur et horodatage serveur**: `senderId` et `createdBy` doivent correspondre strictement à `request.auth.uid` à la création et sont immuables. `createdAt` et `updatedAt` doivent valoir `request.time`.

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
