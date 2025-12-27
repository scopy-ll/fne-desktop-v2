## Objectifs
- Unifier tous les usages de `InvoiceItem` sur la définition `renderer/lib/types-2.ts`.
- Faire de `template-3` la page principale en dev et en prod.
- Aligner les fichiers JSON des connecteurs ERP sur le schéma d’`odoo-14.json`.
- Ne rien modifier sur `licence/verify` (GET) ni sur `Authorization: Bearer <apiKey>`.

## Constat clé (références code)
- `GET /licence/verify`: `renderer/lib/api.ts:151–157`.
- En‑têtes:
  - Token utilisateur: `renderer/lib/api.ts:145–149`.
  - API Key externe pour certification: `renderer/lib/api.ts:188–193`.
- Page `template-3` (filtre déjà camelCase): `renderer/pages/template-3/index.tsx:152–181`.
- Redirection après login: `renderer/pages/login.tsx:30–36` et `renderer/pages/login.tsx:44–49`.
- Chargement initial Electron vers `/home`: `main/background.ts:33–38`.
- Mapping ERP camelCase + champs additionnels encore en snake_case côté main: `main/background.ts:274–285`.
- Tableau documents utilise `certified_state` (snake_case) pour l’affichage/logiciel: `renderer/components/template-3/DocumentTable.tsx:400–431` et sélection: `renderer/components/template-3/DocumentTable.tsx:137–140`.
- Mutation non conforme du type dans le fetch renderer: `renderer/lib/odooXmlRpc.ts:63–74`.

## Unifier `InvoiceItem` (camelCase)
1. Supprimer l’ancienne définition `renderer/lib/types.ts` (elle diverge et n’est pas importée).
2. e-faneler l’UI sur camelCase:
   - Remplacer `certified_state` par `certifiedState` dans `renderer/components/template-3/DocumentTable.tsx` (affichage statut, habilitation, actions) et dans `renderer/pages/template-3/index.tsx` (certification groupée à `106–110`).
   - Conserver les écritures vers Odoo en snake_case uniquement pour les champs Odoo (`updateInvoiceRecord(id, { transfer_state: 'not_sent' })` reste correct).
3. Côté main, renvoyer les champs internes en camelCase pour cohérence:
   - Dans `main/background.ts:274–285`, renommer les ajouts en camelCase: `transferState`, `certifiedState`, `transferDate`, `certifiedDate`; garder `id` et `reference`.
4. Supprimer la mutation non conforme lors du fetch renderer:
   - Dans `renderer/lib/odooXmlRpc.ts:63–74`, ne plus convertir `isRne` en chaîne ni envelopper `item.taxes` dans un tableau; renvoyer les objets tels que mappés par le main (conformes à `types-2.ts`).

## `template-3` comme page principale
1. Modifier le chargement initial Electron pour pointer directement vers `template-3`:
   - Prod: remplacer `app://./home` par `app://./template-3` dans `main/background.ts:34`.
   - Dev: remplacer `http://localhost:${port}/home` par `http://localhost:${port}/template-3` dans `main/background.ts:37`.
2. Les redirections post‑auth restent inchangées (`renderer/pages/login.tsx:30–36`, `44–49`).

## Aligner les connecteurs sur `odoo-14.json`
Pour `main/erp/connectors/odoo-15.json`, `odoo-16.json`, `odoo-17.json`:
- `fields`:
  - Inclure `company_id` (comme 14) et ne pas se limiter à `company_id.name`.
  - Garder `currency_id` et optionnellement `currency_id.name` (utile pour Many2one).
- `fieldMapping`:
  - `establishment`: utiliser `"company_id"` (comme 14).
  - `foreignCurrency`: utiliser `"currency_id"` (comme 14).
  - Ajouter `"reference": "name"`.
- `paymentMapping`:
  - Ajouter le bloc présent dans 14: `{ table: "account.payment", relationField: "matched_payment_ids" }`.
- `defaults`:
  - Aligner en supprimant `reference: null` si présent, pour correspondre à 14.

## Non‑actions confirmées
- Route licence: déjà `GET` (`renderer/lib/api.ts:151–157`).
- En‑têtes `Authorization`:
  - Utilisateur (token) pour `/licence/verify`: `renderer/lib/api.ts:145–149`.
  - `apiKey` pour certification externe: `renderer/lib/api.ts:188–193`.

## Validation
- Lancer l’app en dev et vérifier:
  - Ouverture directe sur `/template-3`.
  - Filtrage et affichage du statut basés sur `certifiedState` sans erreurs.
  - Certification unitaire et groupée fonctionnelles; mises à jour Odoo via `update-record` OK.
- Inspecter un connecteur Odoo 17 après alignement via `validate-mapping` (IPC) pour s’assurer que tous les champs requis sont mappés.
- Tester la certification: `GET /licence/verify` puis POST certification avec `Authorization: Bearer <apiKey>`.

Souhaitez‑vous que j’applique ces modifications maintenant ?