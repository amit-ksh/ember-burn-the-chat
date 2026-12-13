/** The one OpenUI Lang example shown to the model (also used by tests). */
export const EXAMPLE = `root = Scene([plan, budget, more])
plan = Panel("Day 1: Asakusa", [intro, todo])
intro = Text("Start slow in old Tokyo: temples in the morning, river walk at dusk.")
todo = Checklist(["Senso-ji at 8am", "Nakamise snacks", "Sumida river walk", "Dinner in Kappabashi"])
budget = Panel("Daily budget", [total, split])
total = Stat("Per day", "14,000", "JPY")
split = BarChart(["Food", "Transport", "Sights"], [6000, 2000, 6000], "JPY")
more = Panel("Go deeper", [b1, b2])
b1 = Button("Best ramen nearby", "What is the best ramen near Asakusa for a first-timer?")
b2 = Button("Rainy day plan", "Give me a rainy-day version of day 1 in Asakusa")`;
