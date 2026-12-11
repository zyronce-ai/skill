# Karkhana Hisab

Silai karkhana (ladies kapde: Kurta, Set, Gown) ka pura hisab — register ki jagah Android app.

Sab kuch **FREE** par chalta hai. Koi monthly bill nahi, credit card ki zarurat nahi.

- **Maal kahan hai** — kis lot ka maal kis stage par atka hai
- **Roz ki entry** — Cutting → Silai → Dhaga → Press → Office jama
- **Hazri, Kharchi, Advance, Mahine ka hisab** (sirf malik ko)
- **Hindi / English** button se badal jati hai
- **Net na ho to bhi entry chalti hai**, net aane par apne aap chadh jati hai
- **Backup** JSON + Excel, WhatsApp ya Drive par bhej do

---

# Isme kya-kya hai (chhoti si list)

| Kaam | Kaun kar sakta hai |
|---|---|
| Maal kahan hai, Lot, Entry, Report (piece), Hazri | Malik + Supervisor |
| Rate, Salary, Kharchi, Advance, Mahine ka hisab, paisa | **Sirf Malik** |
| Staff / Design add-edit, Login users, Backup-Restore | **Sirf Malik** |

Supervisor ke login mein **ek bhi rupaya kahin nahi dikhta**. Ye sirf button chhupa ke nahi kiya gaya — paisa wala data Firebase ke alag hisse mein hai aur **server ke rules** usko supervisor ko dete hi nahi.

---

# Pehli baar setup (ek hi baar karna hai)

Kul 5 step. Aaram se karo, 30-40 minute lagenge.

## Step 1: Firebase project banao (free)

Firebase = Google ka database, jahan aapka data rahega.

1. Phone ya computer ke browser mein kholo: **https://console.firebase.google.com**
2. Apne Google account se login karo.
3. **"Create a project"** (ya "Add project") par click karo.
4. Project ka naam likho, jaise `mera-karkhana`. **Continue** dabao.
5. "Google Analytics" ka option aaye to usko **band (disable)** kar do. **Create project** dabao.
6. 1 minute ruko, phir **Continue** dabao.

### Firestore (database) chalu karo
7. Left side ke menu mein **Build** → **Firestore Database** par click karo.
8. **Create database** dabao.
9. Edition poochhe to **Standard** chuno.
10. Location mein **asia-south1 (Mumbai)** chuno. (Ek baar chuni location badalti nahi.)
11. **"Start in production mode"** chuno (ye zaruri hai, isse data band rehta hai). **Create** dabao.

### Login (Authentication) chalu karo
12. Left menu mein **Build** → **Authentication** → **Get started** dabao.
13. **Email/Password** par click karo → pehle wala switch **Enable** karo → **Save** dabao.

> **Cloud Storage chalu NAHI karna.** Wo paid plan maangta hai. Design ki photo app khud chhoti karke database mein hi rakh leti hai.

### App ki 5 value copy karo
14. Upar left mein **gear (settings)** → **Project settings** par jao.
15. Neeche **"Your apps"** mein **web ka icon `</>`** dabao.
16. Nickname `karkhana-web` likho, **Register app** dabao.
17. Ab jo code dikhega usme ye 5 cheez hain. Inko kahin copy karke rakho:

```
apiKey:            "AIza...."          ->  VITE_FB_API_KEY
authDomain:        "xxx.firebaseapp.com"  ->  VITE_FB_AUTH_DOMAIN
projectId:         "mera-karkhana"     ->  VITE_FB_PROJECT_ID
appId:             "1:123...:web:abc"  ->  VITE_FB_APP_ID
messagingSenderId: "123456789012"      ->  VITE_FB_MESSAGING_SENDER_ID
```

## Step 2: Rules (suraksha) chadhao

Ye sabse zaruri step hai. Iske bina aapka data khula reh jayega.

1. Firebase Console mein **Firestore Database** → upar **Rules** tab par jao.
2. Jo likha hai usko pura **mita do**.
3. Is repo ki file **`firestore.rules`** ka pura text copy karke wahan **paste** kar do.
   (Ye file aap GitHub par repo mein dekh sakte ho.)
4. **Publish** dabao.

Isi tarah ek baar index bhi chadhane padte hain (list tez chalti hai):
5. **Firestore Database** → **Indexes** tab. Agar app chalate waqt kabhi "index chahiye" wala link aaye, us link par click kar dena, Firebase khud bana dega.

> Agar aap Step 5 (Hosting) kar lete ho, to rules aur index **apne aap** chadh jate hain. Phir ye step haath se karne ki zarurat nahi.

## Step 3: GitHub Secrets daalo

Secrets = chhipi hui settings, jo code mein nahi likhi jatin.

1. GitHub par apni repo kholo.
2. Upar **Settings** tab → left menu mein **Secrets and variables** → **Actions**.
3. **"New repository secret"** green button dabao.
4. Ek-ek karke ye 5 secret banao (Name aur Secret dono bharo, phir **Add secret**):

| Name | Value (Step 1 se) |
|---|---|
| `VITE_FB_API_KEY` | apiKey |
| `VITE_FB_AUTH_DOMAIN` | authDomain |
| `VITE_FB_PROJECT_ID` | projectId |
| `VITE_FB_APP_ID` | appId |
| `VITE_FB_MESSAGING_SENDER_ID` | messagingSenderId |

## Step 4: Keystore (app ki chaabi) ke 4 secret daalo

**Keystore kya hai:** app ka taala-chaabi. Jab nayi APK banti hai, Android dekhta hai ki chaabi wahi hai ya nahi. Chaabi wahi hui to nayi APK **purani ke upar update** ho jati hai aur aapka login/data bana rehta hai. Chaabi badal gayi to Android nayi APK ko doosra app samajhta hai aur purani uninstall karni padti hai.

**Isliye:** keystore ki file ko **Google Drive mein copy karke rakho**. Agar wo kho gayi, to aap aage kabhi update nahi bhej paoge.

Chat mein aapko 4 cheez di gayi hain. Unko bilkul isi tarah daalo (wahi 5 step jaise Step 3 mein):

| Name | Value |
|---|---|
| `ANDROID_KEYSTORE_B64` | lamba base64 text (jo chat mein diya) |
| `KEYSTORE_PASSWORD` | keystore ka password |
| `KEY_ALIAS` | `karkhana` |
| `KEY_PASSWORD` | wahi password |

## Step 5 (optional): Browser wala version

Phone ke app ke alawa computer ke browser mein bhi kholna ho to:

1. Firebase Console → **gear** → **Project settings** → **Service accounts** tab.
2. **"Generate new private key"** dabao → **Generate key** → ek JSON file download hogi.
3. Us file ko Notepad mein kholo, **pura text copy** karo.
4. GitHub → Settings → Secrets and variables → Actions → **New repository secret**
   - Name: `FIREBASE_SERVICE_ACCOUNT`
   - Secret: wahi pura JSON text
5. Ye secret milne ke baad app apne aap `https://<projectId>.web.app` par chadh jayegi, aur rules bhi apne aap publish honge.

> Ye JSON file **bahut private** hai. Kisi ko na bhejo, WhatsApp par na daalo.

---

# Pehla malik (admin) account banao

App mein khud se account banane ka koi raasta nahi hai (jaan-boojh ke). Malik ka login ek baar Firebase website se banta hai.

1. Firebase Console → **Authentication** → **Users** tab → **Add user** dabao.
2. Apna email aur ek password likho (jo yaad rahe). **Add user** dabao.
3. Ab banी hui line mein **User UID** dikhega (lamba code jaise `kR8x...`). Uske upar maus le jao, **copy** kar lo.
4. Left menu → **Firestore Database** → **Data** tab → **Start collection** dabao.
5. Collection ID mein likho: `users` → **Next**.
6. **Document ID** mein wo **UID paste** karo (jo step 3 mein copy kiya).
7. Ab 4 field jodo (har ek ke liye **Add field** dabao):

| Field | Type | Value |
|---|---|---|
| `username` | string | `malik` |
| `name` | string | aapka naam |
| `role` | string | `admin` |
| `disabled` | boolean | `false` |

8. **Save** dabao.
9. **(Ye step optional hai)** Pehli baar aap **email + password** se login kar sakte ho — app khud hi `malik` wala username bana degi. Agar aap pehle se hi username se login karna chahte ho to ye bhi bana do:
   **Start collection** → Collection ID: `logins` → Document ID: `malik` → field:

| Field | Type | Value |
|---|---|---|
| `email` | string | wahi email jo step 2 mein daala |
| `uid` | string | wahi UID |
| `aliasN` | number | `1` |

10. **Save** dabao.

Bas. Ab app mein `malik` + password se login ho jayega (email se bhi ho jayega).

> `role` mein `admin` ke alawa kuch bhi likha ho to kuch nahi dikhega. Aur `users` ka doc sirf admin bana sakta hai, isliye koi apne aap admin nahi ban sakta.

---

# Supervisor ka login (app ke andar se)

1. App mein **Aur** → **Login users** → **Naya supervisor login**.
2. Username (jaise `raju`), naam, aur password likho → **Login banao**.
3. Supervisor ko username aur password bata do. Usko email ki zarurat nahi.

**Password bhool gaya?**
**Aur** → **Login users** → us aadmi ke neeche **Password reset karo** → naya password likho → done. Username **wahi** rehta hai. Purana login usi waqt band ho jata hai. Data kuch nahi jata.

**Supervisor ko hatana?**
**Login band karo** dabao. Usi waqt uska access khatam (sirf app mein nahi, server ke rules par).

---

# APK phone mein kaise daalein

1. GitHub par apni repo kholo → right side **Releases** par click karo.
2. Sabse upar wale release mein **`karkhana-hisab-v1.0.x.apk`** par click karo. Download shuru.
3. Phone kahega **"Is tarah ki file se nuksan ho sakta hai"** → **OK / Download anyway**.
4. Download hone par usi notification par **tap** karo → **Install**.
5. Phone kahega **"Unknown apps install karne ki ijazat nahi"** → **Settings** dabao → **"Allow from this source"** chalu karo → **back** → **Install**.
6. Ho gaya. Home screen par **Karkhana Hisab** ka icon aa jayega.

## Nayi APK (update) kaise lein
Bilkul wahi 1-4 step. **App uninstall nahi karna.** Nayi APK purani ke upar chadh jayegi, login aur data waise hi rahega.

> **TEST APK wali baat:** agar Release ke naam mein "(TEST APK)" likha hai, to matlab Step 4 ke keystore secrets us waqt nahi the. Wo app chal jayegi par **asli signed APK aane par pehle TEST APK ko uninstall karna padega**. Ek baar Step 4 kar lene ke baad sab build asli signed banti hain aur uske baad hamesha update hoti rehti hai.

---

# Roz ka kaam (chhota guide)

**Entry karna**
1. Neeche **Entry** dabao.
2. Tareekh apne aap aaj ki hoti hai (purani tareekh bhi chun sakte ho, aage ki nahi).
3. Bada button daba ke kaam chuno: Cutting / Silai / Dhaga / Press / Office jama.
4. **Lot chuno** (photo ke saath list khulegi).
5. **Kisne kiya** chuno.
6. **Kitne piece** likho (number ka keypad khulega) → **Entry save karo**.
7. "Save ho gaya" aayega. Tareekh, kaam aur lot wahi rahenge, sirf piece khali ho jayega — agli entry turant.

Agar kisi stage mein piece usse pehle wale stage se zyada ho rahe hon, to app poochhegi:
*"Dhyan do: Silai mein 160 ho jayenge, lekin usse pehle sirf 150 hue hain. Phir bhi save karna hai?"*
Haan dabao to save hoga.

**Kadhai (embroidery) ki problem**
Lot kholo → **Kadhai ki problem** → "Kharab nikle, wapas bheje" ya "Theek ho ke aaye" → tareekh aur piece → **Jodo**. Baaki apne aap nikal jayega.

**Kharchi (har Sunday)**
**Aur** → **Kharchi / Advance** → tareekh apne aap pichhla Sunday → jinko paisa diya sirf unke box bharo → **Sab save karo**.

**Mahine ka hisab**
**Aur** → **Mahine ka hisab**. 1 se 10 tareekh tak apne aap **pichhla mahina** khulta hai.
Har aadmi ka card: piece, kamai, salary, chhutti ki kataai, kharchi, advance cut, aur **Dena hai**.
Paisa de dene ke baad **Paid karo** dabao. Uske baad us aadmi ka wo mahina **lock** ho jata hai — entry, chhutti, kharchi kuch badal nahi sakta (rate badalne se bhi purana hisab nahi badlega). Galti se paid kar diya to **Paid hatao**.

**Kharchi kamai se zyada ho gayi to?**
App ₹0 dena hai dikhayegi aur jo baaki bacha wo **agle mahine apne aap kat jayega** (card par laal rang mein likha aayega).

---

# Backup aur Restore (data kabhi na khoye)

Free plan mein Google apne aap backup nahi rakhta, isliye haath se lena zaruri hai.

**Backup lena (hafte mein ek baar)**
1. **Aur** → **Backup / Restore** → **Backup lo**.
2. Do file banengi: ek `.json` (restore ke liye) aur ek `.xlsx` (Excel mein padhne ke liye).
3. Phone ka share menu khulega → **Google Drive** ya **WhatsApp (khud ko)** chuno.
4. Agar 7 din se backup nahi liya, to home screen par apne aap laal-peela reminder aa jata hai.

**Restore karna**
1. **Aur** → **Backup / Restore** → **Backup JSON file chuno**.
2. App dikhayegi kitne record hain.
3. Pakka karne ke liye bade akshar mein **RESTORE** likho → **Restore** dabao.
4. Jis record ki id same hai wo backup wali value se badal jayega. Jo record sirf cloud mein hai aur backup mein nahi, wo waise hi rahega.

> **NAYE (khaali) Firebase project mein restore kar rahe ho to pehle "Pehla malik (admin) account banao" wala step karna ZARURI hai.**
> Wajah: naye project mein aapka `users` doc hota hi nahi, aur uske bina rules aapko bhi kuch likhne nahi dete. Pehle admin account bana lo, phir login karke Restore chalao.
> Usi purane project mein restore kar rahe ho to ye dikkat nahi, seedha chal jayega.

**Phone kho gaya to?**
**Kuch nahi jata.** Data phone mein nahi, Google Firebase mein rehta hai. Naya phone lo, APK daalo, usi username-password se login karo — sab wahi mil jayega.

---

# Free limit ka hisab (Spark plan)

Free plan ki limit: **1 GiB** data, **50,000 reads/din**, **20,000 writes/din**.

40 staff wale busy din ka andaza:

| Kaam | Reads | Writes |
|---|---|---|
| App kholna (home screen) | ~35 | 0 |
| Entry screen pehli baar (staff + lot list) | ~90 (din mein ek baar) | 0 |
| Ek kaam ki entry | 1-2 | **2** (entry + lot ka total, ek hi batch mein) |
| 40 staff x 3 entry | ~400 | ~250 |
| Mahine ka hisab (mahine mein ek baar) | ~3,600 | ~60 |
| **Normal din ka total** | **~1,000 / 50,000** | **~300 / 20,000** |

Matlab limit se **40-50 guna neeche**. Season mein kaam dugna ho jaye to bhi aaram se chalega.

**Jagah:** entry ka data mahine mein ~1.2 MB. 200 design ki photo x 80 KB = ~16 MB. 1 GiB mein **saalon** ka data aa jayega.

Ye kaise kiya gaya:
- Badhne wali list (entry, kharchi, hisab) par **live listener nahi** lagaya. Har screen apni zarurat ka data filter + limit ke saath padhti hai.
- Lot ka total (kitni cutting, kitni silai...) lot ke document par hi **counter** ki tarah rehta hai. Home screen ko entries padhne ki zarurat hi nahi.
- Counter aur entry **ek hi batch** mein likhe jate hain, isliye total aur entry kabhi alag-alag nahi ho sakte.
- Design ki photo alag document mein hai, list khulne par load hi nahi hoti.

---

# Developer ke liye (aapko iski zarurat nahi)

```bash
npm install
cp .env.example .env     # apni Firebase value daalo
npm run dev              # browser mein chalao

npm run test             # hisab ke test
npm run test:rules       # security rules ke test (Firestore emulator)
npm run test:all         # dono

npm run build            # web build
npx cap sync android     # Capacitor
```

APK GitHub Actions banata hai (`.github/workflows/release-apk.yml`). Local par banani ho to Android SDK + JDK 21 chahiye, aur ye env:
`APP_VERSION_CODE`, `APP_VERSION_NAME`, `ANDROID_KEYSTORE_PATH`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`.

## Data kahan rakha hai

| Collection | Kaun padh sakta hai | Kya hai |
|---|---|---|
| `users/{uid}` | apna doc + admin | role (admin/supervisor), disabled |
| `logins/{username}` | ek doc sabko (login se pehle) | sirf internal email alias + uid |
| `staff` | admin + supervisor | naam, kaam, chalu/band — **salary nahi** |
| `staffSalaries` | **sirf admin** | salary + history |
| `designs`, `designPhotos` | admin + supervisor | code, category, photo — **rate nahi** |
| `designRates`, `globalRates` | **sirf admin** | silai/dhaga/press rate + history |
| `lots` | admin + supervisor | lot ki jaankari + stage ke counter |
| `entries` | admin + supervisor | date, stage, lot, aadmi, piece — **rate/paisa ka field likhna hi mana hai** |
| `embIssues` | admin + supervisor | kadhai wapas bheje / aaye |
| `attendance` | admin + supervisor | chhutti (doc id = staff_date, isliye double entry possible nahi) |
| `kharchi`, `advances`, `payments` | **sirf admin** | paisa |
| `locks/{staff}_{month}` | sabhi logged-in | sirf "paid ho gaya" flag (paisa nahi) |
| `meta/backup` | **sirf admin** | pichhle backup ki tareekh |

Rate ka hisab: har entry par uski **date par chal rahe rate** se paisa banta hai (`designRates.history`). Isliye rate badalne se purana mahina nahi badalta. Paid karte waqt saare number `payments` mein **freeze** ho jate hain.
