# FixTrack

FixTrack is a high-fidelity computer lab issue reporting and maintenance prototype for RV College of Engineering, built with React, TypeScript, Vite, Three.js, and Lucide. It includes 12 sample students, 3 lab assistants, a teacher, 150 computers (50 each in AIML Lab 1, AIML Lab 2, and CSE Lab 1), and 26 complaints.

## Run locally

With Node.js 22.12 or newer installed, open PowerShell in the extracted `FixTrack` folder and run:

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the local address printed by Vite. Use `npm.cmd run build` for a type-checked production build.

## Demo logins

| Role | ID | Password |
| --- | --- | --- |
| Student | `1RV25CI187` (or any sample USN or email) | `student-demo` |
| Lab assistant | `nisha.patel@rvce.demo`, `rahul.menon@rvce.demo`, or `priya.desai@rvce.demo` | `assistant-demo` |
| Teacher | `teacher@rvce.demo` | `teacher-demo` |

The sign-in page prefills these. They are demo credentials stored in the source code, not real security.

## Present the demo

Each browser tab keeps its own login. Open three tabs in the same browser and sign in as a student, a lab assistant, and the teacher to watch updates arrive live.

1. **Student:** open **Report an issue**, then choose **Scan QR** and scan a demo label with **Use camera**. You can also upload a QR PNG, try one of the two sample labels, or pick a system from **Live lab map**. Submit the report. The dialog names the assistant who was assigned automatically.
2. **Teacher:** an alert appears, the report is added to **Notifications**, and a red beam lights up over the system on the **Live lab map**.
3. **Lab assistant:** sign in as the assigned assistant and select **Start work** on the report, or drag its card to **Working on**. The beam over the system turns amber.
4. Select **Finish**, enter resolution notes, select **Mark resolved**, and confirm. The beam goes out, the screen comes back on, and both the student and the teacher are notified.
5. **Teacher:** open any complaint to reassign it to another assistant or change its priority.

As the teacher, use **Settings → Reset demo data** to restore the original workspace between presentations.

## Screens

| Workspace | Screens |
| --- | --- |
| Sign-in | Separate student, lab assistant, and teacher logins |
| Student | Overview, issue report with QR scanner, My complaints, complaint detail with timeline, live lab map, notifications |
| Lab assistant | Overview with a repair board and the live lab map, Assigned to me, Pending, In progress, Resolved, complaint management, live lab map, computer inventory, notifications |
| Teacher | Overview with the live lab map, notifications and who is fixing what, All complaints, Pending, In progress, Resolved, reassignment, computer inventory, analytics, settings |

## Live lab map

The lab is a live 3D room, seen from the door. Working screens glow, a red beam marks a system that is not working, and an amber beam marks one being fixed.

| To | Do this |
| --- | --- |
| Look around | Drag. Click the room once, then scroll to zoom |
| Fly to a system | Click it, type its number in **System 1–50**, or press Ctrl+K and search for it |
| Walk to a system | Select **Walk there**. **Find a working system** picks one with the fewest past complaints and walks you to it |
| Visit everything that needs attention | Select **Tour the problems** |
| See which systems break most often | Select **Trouble spots** |
| Replay the last 30 days | Press play, or drag the slider. Red marks are reports and green marks are fixes |
| Highlight one condition | Select it in the legend |
| Switch the lab lights, use the flat plan, or go full screen | Use the three round buttons at the top right |

In full screen the map works as a wall display and turns to whichever system just changed. Browsers without 3D graphics get the flat plan. The map follows the system's reduced motion setting, draws only when something changes, and lowers its own quality on slower computers.

## How it works

- **Automatic assignment:** a new report goes to the assistant with the fewest open issues. If there is a tie, the lab's own assistant gets it.
- **Teacher notifications:** the teacher sees every report, assignment, status change, priority change, internal note, and workstation change.
- **Live lab map:** the teacher's desk is on the right as you enter, with a central pathway and 25 systems on each side. A system with an open complaint shows as **Not working**, or **Under Maintenance** once work starts. Resolving its last open complaint returns it to **Working**.

## What the prototype simulates

- Demo sign-in uses sample accounts.
- QR decoding runs locally through the browser camera or an uploaded image. The two sample buttons let you show the same form update without a camera.
- Complaint updates, attachments, workstation availability, and preferences are stored in the current browser. Live updates reach other tabs of that browser, not other devices. Images are resized for local storage.
- Notifications are in-app status events. Analytics are calculated from sample timestamps and any records added during the demo.
- The included workstation artwork is an ImageGen asset at `public/workstation.webp`.

The built-in ImageGen prompt was:

> Use case: ads-marketing. Photograph for FixTrack, a premium university IT helpdesk dashboard hero and sign-in panel. A single beautifully designed pale silver desktop monitor, standing on a dark computer lab desk, seen from a slight 3/4 angle, with a clean charcoal screen displaying one luminous acid-lime circular ring waveform, like a glowing diagnostic scan. A slim dark keyboard and compact desktop tower complete the scene. Position the full desktop workstation in the RIGHT half of a wide horizontal composition, center-right, with pure near-black charcoal unobstructed negative space on the left for copy overlaid later. The computer is a modern flat panel with a thin bezel. Low-key photographic studio lighting, a directional lime green light beam sweeping from the upper right, textured concrete office wall, disciplined high-end technology campaign, sense of depth, sharp edges and realistic reflections, cinematic blacks, green highlights, no blue tones. Color palette #101510 and vivid yellow-green #d1ff64. No additional monitors, no writing, no typography, no numerals, no logos or watermark.
