# Downhill timing rules

## What v0.1 covers

Version 0.1 covers setup only. Choose the number of phones first, then Race or Timed Training. For a race, choose Single Run or Qualification + Final. English is the default language, with a switch to Croatian. Enduro is outside v1.

Both phone setups support every format.

- **One phone.** One volunteer starts and finishes one rider at a time on a loop.
- **Two phones.** The first volunteer chooses Start or Finish and invites the other station by QR code, link or code.

The start interval defaults to 60 seconds. Volunteers can select 30 seconds or enter a custom interval.

## Planned timing behavior

### Start on the tap

The countdown and beep are reminders. A volunteer can start any waiting rider early or late. Only the tap records a start. With a 60-second interval, a tap at 10:01:07 sets the next target to 10:02:07.

### Match the finish to the rider

On two phones, several riders can be on course together. Runs can last over three minutes, and riders can overtake. Tap a bib at the crossing or capture the time immediately and assign a bib later.

Suppose bib 12 starts at 10:00 and bib 27 at 10:01. Bib 27 passes bib 12. The volunteer accidentally gives bib 12 the 10:04:15.230 finish.

- **Undo Finish** puts bib 12 back on course with the original 10:00 start.
- **Reassign Finish** moves the exact 10:04:15.230 crossing to bib 27. Both starts stay intact. Bib 12 remains on course.

Mark DNS (did not start) and DNF (did not finish) explicitly.

### Keep both taps through an outage

Save each tap on its phone. If Start is offline, Finish must still capture a crossing online before the start arrives. When Start reconnects, match the original times. Repeating the sync must produce just one start and one finish.

### Rank races and training

Show overall standings and Senior, Junior and E-Bike standings. Apply no penalties.

**Single Run.** Each rider gets one race run. The fastest completed run wins.

**Qualification + Final.** Riders with DNS, DNF or no qualifying time still enter the final and start first. For the remaining riders, use a single start list across categories, from slowest qualifier to fastest. For example, a Junior who qualified in 4:10 starts before a Senior who qualified in 3:55. Only the final determines the winner.

**Timed Training.** Each rider has unlimited attempts. Bib 12 can start Run 3 while bib 27 is on Run 1. A DNF on Run 3 affects only that attempt. Rank riders by their best completed run.
