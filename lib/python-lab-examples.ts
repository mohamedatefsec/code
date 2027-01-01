/// أمثلة جاهزة لمعمل البايثون - بسيطة ومتدرّجة، والطالب يعدّل فيها ويجرّب.
export type LabExample = { id: string; title: string; code: string; stdin?: string };

export const LAB_EXAMPLES: LabExample[] = [
  {
    id: "hello",
    title: "أول برنامج: print",
    code: `# أول برنامج ليك في بايثون
print("أهلًا بيك في معمل البايثون!")
print("2 + 3 =", 2 + 3)
`,
  },
  {
    id: "vars",
    title: "المتغيرات والعمليات الحسابية",
    code: `# المتغير صندوق بنحط فيه قيمة
length = 8
width = 5
area = length * width
perimeter = 2 * (length + width)

print("المساحة =", area)
print("المحيط =", perimeter)
print("القسمة:", 17 / 5, " القسمة الصحيحة:", 17 // 5, " الباقي:", 17 % 5)
`,
  },
  {
    id: "input",
    title: "إدخال البيانات: input",
    stdin: "محمد\n16",
    code: `# input() بتقرا من خانة «المدخلات» تحت - كل قيمة في سطر
name = input("اسمك إيه؟ ")
age = int(input("عندك كام سنة؟ "))

print("أهلًا يا", name)
print("بعد 5 سنين هيبقى عندك", age + 5, "سنة")
`,
  },
  {
    id: "if",
    title: "الشرط: if / elif / else",
    stdin: "87",
    code: `score = int(input("درجتك من 100: "))

if score >= 85:
    print("ممتاز 🌟")
elif score >= 75:
    print("جيد جدًا")
elif score >= 65:
    print("جيد")
elif score >= 50:
    print("مقبول")
else:
    print("محتاج مذاكرة أكتر 💪")
`,
  },
  {
    id: "for",
    title: "الحلقة for: جدول الضرب",
    stdin: "7",
    code: `n = int(input("جدول ضرب رقم كام؟ "))

for i in range(1, 11):
    print(n, "x", i, "=", n * i)
`,
  },
  {
    id: "while",
    title: "الحلقة while: عدّ تنازلي",
    code: `count = 5
while count > 0:
    print(count)
    count = count - 1
print("انطلق 🚀")
`,
  },
  {
    id: "lists",
    title: "القوائم: متوسط الدرجات",
    code: `grades = [90, 75, 88, 62, 95]

print("الدرجات:", grades)
print("عدد الطلاب:", len(grades))
print("أعلى درجة:", max(grades))
print("أقل درجة:", min(grades))
print("المتوسط:", sum(grades) / len(grades))

grades.append(80)
grades.sort()
print("بعد الإضافة والترتيب:", grades)
`,
  },
  {
    id: "functions",
    title: "الدوال: def",
    code: `def rectangle_area(length, width):
    return length * width

def is_even(number):
    return number % 2 == 0

print("مساحة مستطيل 6 × 4 =", rectangle_area(6, 4))

for x in [3, 8, 11, 20]:
    if is_even(x):
        print(x, "زوجي")
    else:
        print(x, "فردي")
`,
  },
  {
    id: "guess",
    title: "مشروع صغير: خمّن الرقم",
    stdin: "25\n12\n6\n9\n7",
    code: `import random

# random.seed بتثبّت الرقم السري عشان المثال يشتغل بالمدخلات الجاهزة.
# امسح السطر ده، وغيّر المدخلات، والعب بجد — الرقم هيتغيّر كل مرة!
random.seed(2027)
secret = random.randint(1, 50)
tries = 0

while True:
    guess = int(input("خمّن رقم من 1 لـ 50: "))
    tries += 1
    if guess < secret:
        print("أكبر من كده ⬆️")
    elif guess > secret:
        print("أصغر من كده ⬇️")
    else:
        print("برافو! عرفته في", tries, "محاولات 🎉")
        break
`,
  },
];
