# Apple Health shortcut for Plate

Plate cannot read Apple Health by itself. It is a website saved to the home screen, not an App Store app, so it never sees HealthKit. An iOS Shortcut can read today's Health data and hand Plate a small text update. Plate stores that update on the phone. Nothing is sent to a server. The text sits in the link's hash or on the clipboard, not in the request to the site host.

## Why paste, not just a link

On an iPhone, the Plate icon and Safari do not share saved data. A Shortcuts "Open URLs" action opens Safari. Activity saved there does not show up in the home-screen Plate.

Do this instead:

1. The shortcut copies today's update to the clipboard.
2. You open the Plate icon.
3. You tap **Paste activity**.

That paste runs inside the installed app, so the numbers land in the app you actually use. A link is included below as a spare path if you ever use Plate in Safari. Do not rely on it for the home-screen app.

A day's update is a few hundred characters, well under the length Shortcuts can put in a URL. The limit is not the problem. The separate storage is.

## What you will build

One shortcut, **Plate Activity**, that reads:

- Active energy (kcal)
- Resting energy (kcal)
- Steps
- Workouts: type, minutes, and calories
- Body weight, in pounds

Then it copies a block of text that starts with `plate-activity/1`.

## Build the shortcut

Open **Shortcuts** → **+** → name it **Plate Activity**.

Add these actions in order. Tap the blue tokens to fill them in.

### 1. Today's date

- Search for **Date**, add **Date** (Current Date).
- Add **Format Date**.
  - Date: the Current Date.
  - Date Format: **Custom**.
  - Format String: `yyyy-MM-dd`

### 2. Active energy

- Add **Find Health Samples**.
  - Type: **Active Energy**
  - Unit: **kcal** (the action shows a unit; choose kilocalories)
  - Start Date **is** **Today**. Do not use "in the last 7 days". That filter returns a list, and the shortcut editor can still look like it says today.
  - Leave Group By off. One day does not need a group. If a list is pasted anyway, Plate keeps the first number that is not zero.
- Add **If** "Health Samples" **has any value**.
  - Inside If: add **Get Details of Health Sample**. Sample: Health Samples. Get: **Value**. If several days come back, use **Get Item from List** → **First Item** first, then Get Value.
  - Otherwise: add **Number** `0`.
- Add **Set Variable** after the If. Name it `Active`.

If the If/Otherwise wiring is awkward: skip the If, and if Find returns nothing the later Text action can leave Active blank. Plate accepts a missing number.

### 3. Resting energy

Repeat step 2 with Type **Resting Energy**, unit **kcal**. Save the number as `Resting`.

### 4. Steps

Repeat step 2 with Type **Steps**, unit **count** (or steps). Save the number as `Steps`.

### 5. Weight

- Add **Find Health Samples**.
  - Type: **Body Mass**
  - Unit: **lb**
  - Start Date **is in the last** **7 days** (so a weigh-in from earlier this week still comes through)
  - Sort by: **Start Date**, Order: **Latest First**
  - Limit: turn on Limit, **1**
- **Get Details of Health Sample** → **Value**.
- **Set Variable** `Weight`. If Find returned nothing, use Number `0` and, in the text below, only write the weight line when Weight is greater than 0. Plate ignores a missing line.

If Health is set to kilograms, set the unit to **kg** and in the text use `weightKg` instead of `weightLb`.

### 6. Workouts

- Add **Find Health Samples**.
  - Type: **Workouts**
  - Start Date **is** **Today**
- Add **Repeat with Each**.
  - Inside the repeat, add three **Get Details of Health Sample** actions, Sample: **Repeat Item**:
    1. **Workout Type**
    2. **Duration**. Set the unit to **minutes** when the action offers a unit. If it only returns seconds, add **Calculate** Duration ÷ 60.
    3. **Total Energy Burned** (sometimes labeled **Calories**), unit **kcal**. If a workout has no calories, Shortcuts may pass nothing; use `0` in that case.
  - Add **Text** inside the repeat:

    ```
    workout [Workout Type] [Minutes] [Calories]
    ```

  - After the repeat, the repeat result is a list of those lines. Add **Combine Text** with **New Lines**, or let the Text action in step 7 use **Repeat Results**.

### 7. The update Plate can read

Add **Text**. Put the variables in the brackets by tapping the keyboard's variable button. Do not type the brackets yourself.

```
plate-activity/1
date [Formatted Date]
active [Active]
resting [Resting]
steps [Steps]
weightLb [Weight]
[Repeat Results]
```

Example of what the finished text looks like:

```
plate-activity/1
date 2026-11-18
active 400
resting 1500
steps 8000
weightLb 160
workout Outdoor Run 30 250
workout Yoga 20
```

`workout` lines are optional. The last number is calories. A workout with no calorie number is fine: `workout Yoga 20`.

### 8. Copy it

- Add **Copy to Clipboard**. Content: the Text from step 7.
- Add **Show Notification**. Title: `Plate`. Body: `Activity copied. Open the Plate icon and tap Paste activity.`

Do **not** add Open URLs if you use the home-screen app. That opens Safari.

Optional: add **Open App** and choose **Plate** if it appears in the list (home-screen web apps sometimes show up there). You still tap **Paste activity** after it opens. The shortcut cannot push the numbers in by itself.

## Save it into Plate

1. Run the shortcut once from Shortcuts and allow **Health** access when asked.
2. Open **Plate from the home-screen icon**, not from the Safari tab.
3. On Today, tap **Paste activity** (or Settings → Apple Health → Paste activity).
4. If iOS asks to allow Paste, allow it.
5. Today then shows calories burned next to calories eaten, plus steps, weight, and workouts when the shortcut found them.

To bring in a file instead: in the shortcut, after the Text action, add **Save File** (ask where to save, iCloud Drive is fine). In Plate's home-screen app, Settings → Apple Health → Import an activity file, and pick that file.

## Every day at 9 PM

1. Shortcuts → **Automation** → **+** → **Time of Day**.
2. 9:00 PM, **Daily**.
3. Next → **New Blank Automation** is already the shortcut list. Choose **Plate Activity** (or add the actions).
4. Tap the automation, turn off **Ask Before Running**, and confirm.
5. iOS may still ask the first time it reads Health, and some iOS versions keep a notification you must tap before a Health automation runs. If a banner appears at 9 PM, tap it, then open Plate and tap **Paste activity**.

The automation copies the text. It does not type it into Plate. The paste tap is the step that stores it in the app.

## If you use Plate in Safari instead

Only do this if you do **not** use the home-screen icon. Add **URL** with:

```
https://your-site.example/#/activity?d=[Text]
```

Replace `your-site.example` with the address where you opened Plate. Use the Text from step 7 as the `d` value. Shortcuts will encode it. Then **Open URLs**.

The `#/activity?d=` part stays in the browser and is not sent to the site host. This writes into Safari's Plate, not the icon's Plate.

## Calorie target

Settings → Apple Health → **Add calories burned to the calorie target** is off. Turn it on and tap **Save settings** if you want today's calorie goal to become your target plus active calories. Eaten and burned are shown either way. Resting energy is shown on the activity card and is not added to the target, because active energy from Apple Health already includes workouts.

## Weight

Weight is stored in kilograms and shown in pounds and kilograms. History shows the latest weight and the change since the earliest weight Plate has in the last 90 days.
