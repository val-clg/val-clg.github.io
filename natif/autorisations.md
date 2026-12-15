# Textes d'autorisation pour les applis natives (iOS et Android)

À coller tels quels quand on emballera Klutchy avec Capacitor. Apple refuse une appli dont les phrases sont vagues (« L'appli a besoin du micro ») : chaque texte dit **quand** et **pourquoi**.

Dans l'appli web, le micro a déjà sa fenêtre d'explication avant la question du téléphone (`#micask` dans `index.html`, `js/permissions.js`), et les notifications ont leur carte dans Activité.

## iOS : `ios/App/App/Info.plist`

| Clé | Texte (français) |
|---|---|
| `NSMicrophoneUsageDescription` | Klutchy utilise le micro seulement quand tu rejoins un salon vocal, pour que les autres joueurs t'entendent. Ta voix n'est jamais enregistrée. |
| `NSCameraUsageDescription` | Klutchy utilise l'appareil photo quand tu choisis de prendre ta photo de profil ou de filmer un clip à publier. |
| `NSPhotoLibraryUsageDescription` | Klutchy accède à tes photos et vidéos quand tu choisis un clip à publier, une couverture ou ta photo de profil. |
| `NSPhotoLibraryAddUsageDescription` | Klutchy enregistre dans ta galerie les clips et cartes de joueur que tu choisis de télécharger. |

Les notifications n'ont pas de texte dans `Info.plist` : la question est posée par `PushNotifications.requestPermissions()`, à appeler seulement depuis le bouton « Activer » (carte en haut d'Activité ou Profil › Paramètres), jamais au lancement.

Pour l'App Store en anglais, mettre aussi ces textes dans `en.lproj/InfoPlist.strings` :

```
"NSMicrophoneUsageDescription" = "Klutchy uses the microphone only when you join a voice room, so other players can hear you. Your voice is never recorded.";
"NSCameraUsageDescription" = "Klutchy uses the camera when you choose to take your profile picture or film a clip to post.";
"NSPhotoLibraryUsageDescription" = "Klutchy accesses your photos and videos when you pick a clip to post, a cover or your profile picture.";
"NSPhotoLibraryAddUsageDescription" = "Klutchy saves to your library the clips and player cards you choose to download.";
```

Et les versions françaises dans `fr.lproj/InfoPlist.strings` (mêmes clés, textes du tableau).

## Android : `android/app/src/main/AndroidManifest.xml`

```xml
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
```

Android n'affiche pas de phrase personnalisée dans sa fenêtre : on montre notre explication juste avant (même texte que pour iOS). Dans la fiche Google Play, section « Sécurité des données », déclarer :

- **Audio (voix)** : utilisée pour les salons vocaux, non collectée, non stockée (transmise directement entre participants).
- **Photos et vidéos** : collectées quand l'utilisateur publie, pour le fonctionnement de l'appli, supprimables.
- **Messages** : messages privés et de groupe, pour le fonctionnement de l'appli, supprimables.
- **Identifiants de l'appareil (jeton de notification)** : pour les notifications, supprimés à la déconnexion.

## Notifications en natif

Dans l'appli web, les notifications passent par Web Push (`supabase/functions/push`). Dans les applis natives, il faudra les envoyer par Apple (APNs) et Google (Firebase Cloud Messaging) : même table `push_subscriptions`, avec une colonne pour le type d'appareil, et la même fonction qui choisit le bon canal.
