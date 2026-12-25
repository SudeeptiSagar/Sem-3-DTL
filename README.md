# FixTrack

FixTrack is a high-fidelity computer lab issue reporting and maintenance prototype for RV College of Engineering, built with React, TypeScript, Vite, and Lucide. It includes 12 sample students, 3 lab assistants, 18 computers across AIML Lab 1, AIML Lab 2, and CSE Lab 1, and 26 complaints.

## Run locally

With Node.js 22.12 or newer installed, open PowerShell in the extracted `FixTrack` folder and run:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the local address printed by Vite. Use `npm.cmd run build` for a type-checked production build.

## Present the demo

1. Choose **Student** and enter the demo workspace using the prefilled fields. The default demo USN is `1RV25CI187`.
2. Open **Report an issue**, then choose **Scan QR** and scan a printed demo label with **Use camera**. You can also upload a QR PNG or try one of the two sample labels in the dialog. Confirm the lab and computer ID filled in automatically, then submit a report and keep the new complaint ID.
3. Select **Switch to lab assistant**. Open the new report from the staff overview or search for its ID in **All complaints**.
4. Assign an assistant, set the status to **In Progress**, and save. Add an internal note if useful. Enter resolution notes and select **Mark resolved**, then confirm.
5. Switch back to the **Student** role and open the report under **My complaints**. The repair timeline and resolution notes reflect the staff updates.
6. In the staff view, open **Computer inventory** and select **LAB-PC-07** to see its complaint and maintenance history.

Use **Settings → Reset demo data** to restore the original workspace between presentations.

## Screens

| Workspace | Screens |
| --- | --- |
| Sign-in | Student and lab assistant demo sign-in |
| Student | Overview, issue report with QR simulator, My complaints, complaint detail with timeline, notifications |
| Lab assistant | Overview, All complaints, Pending issues, In progress, Resolved, complaint management, computer inventory, computer detail with maintenance history, analytics, settings |

## What the prototype simulates

- Demo sign-in and role switching use sample accounts.
- QR decoding runs locally through the browser camera or an uploaded image. The two sample buttons let you show the same form update without a camera.
- Complaint updates, attachments, workstation availability, and preferences are stored in the current browser. Images are resized for local storage.
- Notifications are in-app status events. Analytics are calculated from sample timestamps and any records added during the demo.
- The included workstation artwork is an ImageGen asset at `public/workstation.webp`.

The built-in ImageGen prompt was:

> Use case: ads-marketing. Photograph for FixTrack, a premium university IT helpdesk dashboard hero and sign-in panel. A single beautifully designed pale silver desktop monitor, standing on a dark computer lab desk, seen from a slight 3/4 angle, with a clean charcoal screen displaying one luminous acid-lime circular ring waveform, like a glowing diagnostic scan. A slim dark keyboard and compact desktop tower complete the scene. Position the full desktop workstation in the RIGHT half of a wide horizontal composition, center-right, with pure near-black charcoal unobstructed negative space on the left for copy overlaid later. The computer is a modern flat panel with a thin bezel. Low-key photographic studio lighting, a directional lime green light beam sweeping from the upper right, textured concrete office wall, disciplined high-end technology campaign, sense of depth, sharp edges and realistic reflections, cinematic blacks, green highlights, no blue tones. Color palette #101510 and vivid yellow-green #d1ff64. No additional monitors, no writing, no typography, no numerals, no logos or watermark.
