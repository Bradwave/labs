# Limit Lab XR: design notes

## 1. The function before its graph

Students often take a function to be its graph, and a limit to be something the pencil does near a point. The definition speaks of neither: it speaks of inputs, outputs, and where the first are sent. So the lab starts with two axes that are not even perpendicular, and a stream of beams from one to the other. The axes can be turned and moved, and the function stays the same.

| Step | What changes | What it says |
| --- | --- | --- |
| Free | nothing yet | a function is what it does |
| Square | the axes turn to a right angle | same function, another arrangement |
| Graph | the beams turn a sharp corner, the corners stay lit | the graph is the set of corners (x, f(x)) |
| Tunnel | an axis for ε comes out of the plane | the answer for every ε at once |

A jump tears the band in two: no closing of δ brings the two pieces together. sin(2/x) does not tear it, and still the outputs never gather: continuity away from x₀ is not enough. x·sin(2/x) oscillates just as often and has a limit. The three together are the point of the list.

The beam of x₀ is there, grey, and never counts: 0 < |x − x₀|.

## 2. Two hands, two quantifiers

One hand holds ε, the other δ, at the same time. What the pinch has to get right (`js/pinch.js`):

| Problem | Answer |
| --- | --- |
| Hands tremble at 8–12 Hz, tracking adds noise | One Euro filter with a dead zone on speed, and a small mechanical play: still hand, still interval; quick hand, no lag |
| Taking an interval makes it jump to the fingers | it is taken when the fingers match its ends, and any gap left is absorbed while they move |
| Opening the fingers to let go changes the value | a hold ends by moving the hand away, and the value goes back to the one before it left |
| Tracked fingertips never get to 0 when they touch | the lab learns the thickness of the fingers and takes it away |
| Closed fingers cannot close more | held closed for a moment, the axis grows until the interval is 4.7 cm wide: open, take it again, go on. Wide open and still: back up |
| Fingers hidden from the cameras for a moment | the hold survives short losses, and lets go at the last value after long ones |
| Two hands on the same axis | each hand takes the nearest free axis |

ε → 0 becomes something you do again and again, each time at a smaller scale, and it never ends. That is the content of "for every ε".

## 3. The challenge

Closing ε yourself is exploring; the definition is a game against someone who chooses ε. So in the challenge ε is out of your hands, and it shows: a padlock on the interval, a card over the scene with the round, the locked ε, and two answers.

- **Rounds**: ε is halved and locked, you find δ and hold it, and again.
- **Chase**: ε closes slowly as long as every beam lands inside.
- **The claim**: winning rounds proves nothing about "every ε". The game ends only when you say "δ always exists" or "no δ here". If you say "always" and it is false, the reply is an ε that beats every δ: a counterexample, not a mark. If you say "no δ" too early, you are told that one exists, not which.
- **Mystery function**: no name, no formula, no graph until you answer.

While a challenge is on, nothing on the screen tells whether a δ exists.

## 4. The tunnel

Each pair (ε, δ) is a window on the graph, 2δ wide and 2ε high. Stand the windows one behind the other, at a distance ε from the graph, each with its best δ: they make a tunnel that narrows towards (x₀, L).

- It goes all the way: for every ε there is a δ. The limit is L.
- A wall closes it at ε = m: below m no δ works. If L is just the wrong number, m is its distance from the limit, and moving L moves the wall. If there is no limit, no L removes it.
- **Left and right**: how far one can go on one side only. At a jump with L on one of the two values, half a tunnel goes past the wall: a one-sided limit.
- **The shadow** on the floor is bounded by ε ↦ δₘₐₓ(ε), the winning strategy as a function (a Skolem function).
- **ε : δₘₐₓ** tends to |f′(x₀)|: a narrow tunnel is a steep function. A door to derivatives.
- **Walking it**: ε shrinks by itself, δ follows with the best answer.
- With "the best δ" off, only the pairs you tried are there, green or red: the tunnel can be guessed before it is seen.

## 5. Next

- Tune `PINCH` on a Quest 3.
- A challenge for two: one student is Mr. ε, the other answers.
- f(x₀) = L or not: continuity as a fifth step, with the grey beam that counts again.
