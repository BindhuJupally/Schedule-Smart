from math import ceil
from collections import defaultdict
from ortools.sat.python import cp_model

def generate_timetable(courses, weeks=12, days_per_week=5, hours_per_day=8):
    """
    Generates a timetable with:
      1) Single dimension of size days_per_week*hours_per_day.
      2) For each lecture block: start_var + duration = end_var => interval.
      3) No teacher/class overlap using AddNoOverlap.
      4) If start_day != end_day, then end_var % hours_per_day == 0.
      5) Distribution: each course can have at most 'x' blocks per day, where
         x = ceil( blocks_needed / days_per_week ).

    :param courses: List of dicts, each like:
        {
            'id': 'C1',
            'teacher': 'T1',
            'class': 'ClassA',
            'total_hours': 30,
            'lecture_duration': 2
        }
    :param weeks: number of weeks in the semester
    :param days_per_week: e.g. 5
    :param hours_per_day: e.g. 8
    :return: A timetable or None if infeasible
    """

    # 1) Calculate how many lecture blocks each course needs PER WEEK
    course_blocks_per_week = []
    for c in courses:
        weekly_hours = c['total_hours'] / weeks
        blocks = ceil(weekly_hours / c['lecture_duration'])
        course_blocks_per_week.append(blocks)

    model = cp_model.CpModel()

    total_slots = days_per_week * hours_per_day  # The 1D timeline length

    # We'll build:
    #   start_var in [0..total_slots - dur]
    #   end_var   = start_var + dur
    #   interval_var for [start_var, end_var)
    # Then group by teacher/class for AddNoOverlap.

    teacher_intervals = defaultdict(list)
    class_intervals   = defaultdict(list)

    # For distribution: we need to count how many blocks of a course fall on each day.
    # Instead of bounding each day_count_var by course_blocks_per_week[idx],
    # we use 'x' directly: x = ceil(blocks_needed / days_per_week).

    course_day_count = []
    for idx, c in enumerate(courses):
        x = ceil(course_blocks_per_week[idx] / days_per_week)
        # day_count_vars are each bounded by x
        day_count_vars = [
            model.NewIntVar(0, x, f'day_count_c{idx}_d{d}')
            for d in range(days_per_week)
        ]
        course_day_count.append(day_count_vars)

    lecture_data = []
    is_on_day = []  # is_on_day[lec_id][d] => bool
    lec_id_counter = 0

    for c_idx, c in enumerate(courses):
        blocks_needed = course_blocks_per_week[c_idx]
        dur = c['lecture_duration']

        for block_i in range(blocks_needed):
            start_var = model.NewIntVar(0, total_slots - dur, f'start_c{c_idx}_b{block_i}')
            end_var   = model.NewIntVar(0, total_slots,       f'end_c{c_idx}_b{block_i}')
            model.Add(end_var == start_var + dur)

            # NEW: Add half-day constraint
            # Calculate the hour within the day (0 to hours_per_day-1)
            hour_of_day = model.NewIntVar(0, hours_per_day-1, f'hour_of_day_c{c_idx}_b{block_i}')
            model.AddModuloEquality(hour_of_day, start_var, hours_per_day)
            
            # Calculate if this lecture is in first half (True) or second half (False)
            mid_hour = hours_per_day // 2
            is_first_half = model.NewBoolVar(f'is_first_half_c{c_idx}_b{block_i}')
            
            # If in first half: hour_of_day + duration <= mid_hour
            # If in second half: hour_of_day >= mid_hour
            model.Add(hour_of_day + dur <= mid_hour).OnlyEnforceIf(is_first_half)
            model.Add(hour_of_day >= mid_hour).OnlyEnforceIf(is_first_half.Not())

            interval_var = model.NewIntervalVar(start_var, dur, end_var,
                                                f'interval_c{c_idx}_b{block_i}')

            # Group by teacher/class for no-overlap
            teacher_intervals[c['teacher']].append(interval_var)
            class_intervals[c['class']].append(interval_var)

            # 2) Day boundary condition:
            day_s = model.NewIntVar(0, days_per_week - 1, f'dayStart_c{c_idx}_b{block_i}')
            day_e = model.NewIntVar(0, days_per_week - 1, f'dayEnd_c{c_idx}_b{block_i}')

            model.Add(day_s * hours_per_day <= start_var)
            model.Add(start_var < (day_s + 1) * hours_per_day)

            model.Add(day_e * hours_per_day <= end_var - 1)
            model.Add(end_var - 1 < (day_e + 1) * hours_per_day)

            day_diff = model.NewBoolVar(f'dayDiff_c{c_idx}_b{block_i}')
            model.Add(day_s != day_e).OnlyEnforceIf(day_diff)
            model.Add(day_s == day_e).OnlyEnforceIf(day_diff.Not())

            remainder = model.NewIntVar(0, hours_per_day - 1, f'remainder_c{c_idx}_b{block_i}')
            model.AddModuloEquality(remainder, end_var, hours_per_day)
            model.Add(remainder == 0).OnlyEnforceIf(day_diff)
          
            # For distribution: choose day_s as the day for counting
            bools_for_this_lecture = []
            for d in range(days_per_week):
                bvar = model.NewBoolVar(f'is_on_day{d}_c{c_idx}_b{block_i}')
                model.Add(day_s == d).OnlyEnforceIf(bvar)
                model.Add(day_s != d).OnlyEnforceIf(bvar.Not())
                bools_for_this_lecture.append(bvar)

            lecture_data.append({
                'course_idx': c_idx,
                'start_var': start_var,
                'end_var': end_var,
                'day_s': day_s,
                'day_e': day_e,
                'block_idx': block_i,
                'class_id': c['class']
            })
            is_on_day.append(bools_for_this_lecture)

            lec_id_counter += 1

    # AddNoOverlap
    for t_id, intervals in teacher_intervals.items():
        model.AddNoOverlap(intervals)
    for clz, intervals in class_intervals.items():
        model.AddNoOverlap(intervals)

    # 4) Distribution constraint: sum of is_on_day[i][d] for each course <= x
    course_to_lecture_ids = defaultdict(list)
    for i, lec in enumerate(lecture_data):
        course_to_lecture_ids[lec['course_idx']].append(i)

    for c_idx, c in enumerate(courses):
        x = ceil(course_blocks_per_week[c_idx] / days_per_week)
        for d in range(days_per_week):
            model.Add(
                sum(is_on_day[i][d] for i in course_to_lecture_ids[c_idx]) <= x
            )
            
    #
    # NEW: For each class, we want to minimize the busiest day usage
    #
    # Step 1) Identify all classes
    classes = set(lec['class_id'] for lec in lecture_data)
    classes = list(classes)  # to have a stable iteration order

    # Step 2) For each class + day, define day_usage_class[c][d]
    #         = sum of lectures that belong to class c on day d
    # We'll store them in a dict: day_usage_class[(clz, d)] = intVar
    day_usage_class = {}
    lec_count = len(lecture_data)
    for clz in classes:
        for d in range(days_per_week):
            usage_var = model.NewIntVar(0, lec_count, f'day_usage_{clz}_{d}')
            day_usage_class[(clz, d)] = usage_var

    # Step 3) Link day_usage_class[(clz, d)] to is_on_day logic
    # i.e. day_usage_class[(clz, d)] = sum( is_on_day[i][d] ) for all i that belong to that class
    for clz in classes:
        relevant_lectures = [i for i, lec in enumerate(lecture_data) if lec['class_id'] == clz]
        for d in range(days_per_week):
            model.Add(
                day_usage_class[(clz, d)] == sum(is_on_day[i][d] for i in relevant_lectures)
            )

    # Step 4) For each class, define max_usage_class[c] = max(day_usage_class[c,d] for d)
    # Then we'll minimize the sum of all these max_usage_class
    max_usage_class = {}
    for clz in classes:
        mv = model.NewIntVar(0, lec_count, f'max_usage_{clz}')
        max_usage_class[clz] = mv
        for d in range(days_per_week):
            # day_usage_class[(clz, d)] <= mv
            model.Add(day_usage_class[(clz, d)] <= mv)

    # Step 5) sum_of_max = sum( max_usage_class[clz] for clz in classes )
    sum_of_max = model.NewIntVar(0, lec_count*len(classes), 'sum_of_max_class_usage')
    model.Add( sum_of_max == sum(max_usage_class[clz] for clz in classes) )

    # Step 6) Minimize sum_of_max
    model.Minimize(sum_of_max)
    #

    solver = cp_model.CpSolver()
    status = solver.Solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return None

    # 6) Extract schedule
    schedule = []
    for idx, c in enumerate(courses):
        schedule.append({
            'course_id': c['id'],
            'teacher':   c['teacher'],
            'class':     c['class'],
            'lectures':  []
        })

    for lec in lecture_data:
        c_idx = lec['course_idx']
        s_val = solver.Value(lec['start_var'])
        e_val = solver.Value(lec['end_var'])
        ds    = solver.Value(lec['day_s'])
        de    = solver.Value(lec['day_e'])
        schedule[c_idx]['lectures'].append((ds, s_val, e_val, de))

    return schedule


import csv
import sys

def timetable_to_csv(timetable, days_per_week, hours_per_day, output_file=None):
    """
    Convert the timetable into a CSV table of shape (days x hours).
    Each cell shows a list of courses occupying that hour slot.
    If output_file is provided, writes CSV there; else prints to stdout.
    """
    # 1) Build a grid: [day][hour] -> list of courses
    #    Initialize empty lists in each cell
    grid = [[[] for _ in range(hours_per_day)] for _ in range(days_per_week)]

    # 2) Fill the grid
    for course in timetable:
        cid = course['course_id']
        for (day_start, start_slot, end_slot, day_end) in course['lectures']:
            # Each lecture spans hours from start_slot .. end_slot-1
            # The 'day_start' tells us which day in [0..days_per_week-1].
            # The hour-of-day is start_slot % hours_per_day,
            # but since we also used a single dimension, it should still align with day_start * hours_per_day <= start_slot < (day_start+1)*hours_per_day
            hour_of_day = start_slot % hours_per_day
            duration = end_slot - start_slot
            for h in range(hour_of_day, hour_of_day + duration):
                grid[day_start][h].append(cid)

    # 3) Write the CSV (either to stdout or a file)
    if output_file:
        out = open(output_file, 'w', newline='')
    else:
        out = sys.stdout

    writer = csv.writer(out)

    # Write header row: "Day\\Hour", then columns 0..hours-1
    header = ["Day\\Hour"] + [f"Hour {h}" for h in range(hours_per_day)]
    writer.writerow(header)

    # For each day, produce one row
    for d in range(days_per_week):
        row_data = [f"Day {d}"]
        for h in range(hours_per_day):
            # Join courses in that cell by semicolons (or commas)
            cell_courses = "; ".join(grid[d][h])
            row_data.append(cell_courses)
        writer.writerow(row_data)

    if output_file:
        out.close()

import os

def export_csv_by_teacher(timetable, days_per_week, hours_per_day, output_dir='.'):
    """
    For each teacher, create a CSV file named 'teacher_{teacher_id}.csv'
    with a grid (rows=days, columns=hours). Each cell contains the
    course(s) the teacher is teaching in that slot.

    :param timetable: List of dicts (course schedule)
    :param days_per_week: e.g. 5
    :param hours_per_day: e.g. 8
    :param output_dir: directory in which to write the CSV files
    """
    # 1) Gather teacher IDs from the timetable
    teacher_ids = set(entry['teacher'] for entry in timetable)

    # 2) Build a structure for each teacher: [day][hour] -> list of (course_id, class_id)
    teacher_grids = {}
    for t_id in teacher_ids:
        # Initialize empty grid of day x hour
        teacher_grids[t_id] = [[[] for _ in range(hours_per_day)] for _ in range(days_per_week)]

    # 3) Fill the grids
    for entry in timetable:
        t_id = entry['teacher']
        course_id = entry['course_id']
        class_id = entry['class']
        lectures = entry['lectures']  # list of (day_s, start_slot, end_slot, day_e)
        for (day_s, start_slot, end_slot, _) in lectures:
            hour_of_day = start_slot % hours_per_day
            duration = end_slot - start_slot
            for h in range(hour_of_day, hour_of_day + duration):
                teacher_grids[t_id][day_s][h].append(f"{course_id}({class_id})")

    # 4) Write a CSV for each teacher
    for t_id in teacher_ids:
        filename = os.path.join(output_dir, f"teacher_{t_id}.csv")
        with open(filename, 'w', newline='') as outfile:
            writer = csv.writer(outfile)
            # Header row
            header = ["Day\\Hour"] + [f"Hour {h}" for h in range(hours_per_day)]
            writer.writerow(header)

            # Each day -> one row
            for d in range(days_per_week):
                row_data = [f"Day {d}"]
                for h in range(hours_per_day):
                    # Join all course/class combos for that cell
                    cell_content = "; ".join(teacher_grids[t_id][d][h])
                    row_data.append(cell_content)
                writer.writerow(row_data)

        print(f"Written teacher timetable CSV: {filename}")

def export_csv_by_class(timetable, days_per_week, hours_per_day, output_dir='.'):
    """
    For each class, create a CSV file named 'class_{class_id}.csv'
    with a grid (rows=days, columns=hours). Each cell contains
    the course(s) that class has in that slot.

    :param timetable: List of dicts (course schedule)
    :param days_per_week: e.g. 5
    :param hours_per_day: e.g. 8
    :param output_dir: directory in which to write the CSV files
    """
    import csv
    import os

    # 1) Gather class IDs
    class_ids = set(entry['class'] for entry in timetable)

    # 2) Build a grid for each class: [day][hour] -> list of course+teacher
    class_grids = {}
    for clz in class_ids:
        class_grids[clz] = [[[] for _ in range(hours_per_day)] for _ in range(days_per_week)]

    # 3) Fill the grids
    for entry in timetable:
        clz = entry['class']
        course_id = entry['course_id']
        teacher_id = entry['teacher']
        lectures = entry['lectures']
        for (day_s, start_slot, end_slot, _) in lectures:
            hour_of_day = start_slot % hours_per_day
            duration = end_slot - start_slot
            for h in range(hour_of_day, hour_of_day + duration):
                class_grids[clz][day_s][h].append(f"{course_id}({teacher_id})")

    # 4) Write CSV for each class
    for clz in class_ids:
        filename = os.path.join(output_dir, f"class_{clz}.csv")
        with open(filename, 'w', newline='') as outfile:
            writer = csv.writer(outfile)
            # Header row
            header = ["Day\\Hour"] + [f"Hour {h}" for h in range(hours_per_day)]
            writer.writerow(header)

            for d in range(days_per_week):
                row_data = [f"Day {d}"]
                for h in range(hours_per_day):
                    cell_content = "; ".join(class_grids[clz][d][h])
                    row_data.append(cell_content)
                writer.writerow(row_data)

        print(f"Written class timetable CSV: {filename}")

def main(data, weeks, days_per_week, hours_per_day):
    return generate_timetable(data, weeks, days_per_week, hours_per_day)

# ------------------- Example usage -------------------
if __name__ == "__main__":
    # courses_data = [
    #     {
    #         'id': 'C1',
    #         'teacher': 'T1',
    #         'class': 'ClassA',
    #         'total_hours': 30,
    #         'lecture_duration': 2
    #     }, # 2 (2 hour) classes per week
    #     {
    #         'id': 'C2',
    #         'teacher': 'T1',
    #         'class': 'ClassB',
    #         'total_hours': 25,
    #         'lecture_duration': 1
    #     }, # 3 (1 hour) classes per week
    #     {
    #         'id': 'C3',
    #         'teacher': 'T2',
    #         'class': 'ClassA',
    #         'total_hours': 24,
    #         'lecture_duration': 2
    #     }, # 1 (2 hour) class per week
    # ]

    courses_data = [
        # ---------- Class A (6 courses) ----------
        {
            'id': 'A1',
            'teacher': 'T1',
            'class': 'ClassA',
            'total_hours': 30,
            'lecture_duration': 2
        },
        {
            'id': 'A2',
            'teacher': 'T2',
            'class': 'ClassA',
            'total_hours': 24,
            'lecture_duration': 3
        },
        {
            'id': 'A3',
            'teacher': 'T3',
            'class': 'ClassA',
            'total_hours': 36,
            'lecture_duration': 1
        },
        {
            'id': 'A4',
            'teacher': 'T4',
            'class': 'ClassA',
            'total_hours': 28,
            'lecture_duration': 2
        },
        {
            'id': 'A5',
            'teacher': 'T5',
            'class': 'ClassA',
            'total_hours': 32,
            'lecture_duration': 1
        },
        {
            'id': 'A6',
            'teacher': 'T6',
            'class': 'ClassA',
            'total_hours': 40,
            'lecture_duration': 3
        },

        # ---------- Class B (6 courses) ----------
        {
            'id': 'B1',
            'teacher': 'T7',
            'class': 'ClassB',
            'total_hours': 20,
            'lecture_duration': 2
        },
        {
            'id': 'B2',
            'teacher': 'T8',
            'class': 'ClassB',
            'total_hours': 26,
            'lecture_duration': 3
        },
        {
            'id': 'B3',
            'teacher': 'T9',
            'class': 'ClassB',
            'total_hours': 34,
            'lecture_duration': 1
        },
        {
            'id': 'B4',
            'teacher': 'T10',
            'class': 'ClassB',
            'total_hours': 30,
            'lecture_duration': 1
        },
        {
            'id': 'B5',
            'teacher': 'T11',
            'class': 'ClassB',
            'total_hours': 36,
            'lecture_duration': 2
        },
        {
            'id': 'B6',
            'teacher': 'T12',
            'class': 'ClassB',
            'total_hours': 24,
            'lecture_duration': 3
        },

        # ---------- Class C (6 courses) ----------
        {
            'id': 'C1',
            'teacher': 'T1',
            'class': 'ClassC',
            'total_hours': 32,
            'lecture_duration': 2
        },
        {
            'id': 'C2',
            'teacher': 'T2',
            'class': 'ClassC',
            'total_hours': 36,
            'lecture_duration': 1
        },
        {
            'id': 'C3',
            'teacher': 'T3',
            'class': 'ClassC',
            'total_hours': 28,
            'lecture_duration': 3
        },
        {
            'id': 'C4',
            'teacher': 'T4',
            'class': 'ClassC',
            'total_hours': 24,
            'lecture_duration': 2
        },
        {
            'id': 'C5',
            'teacher': 'T5',
            'class': 'ClassC',
            'total_hours': 40,
            'lecture_duration': 1
        },
        {
            'id': 'C6',
            'teacher': 'T6',
            'class': 'ClassC',
            'total_hours': 34,
            'lecture_duration': 3
        },

        # ---------- Class D (6 courses) ----------
        {
            'id': 'D1',
            'teacher': 'T7',
            'class': 'ClassD',
            'total_hours': 28,
            'lecture_duration': 2
        },
        {
            'id': 'D2',
            'teacher': 'T8',
            'class': 'ClassD',
            'total_hours': 32,
            'lecture_duration': 1
        },
        {
            'id': 'D3',
            'teacher': 'T9',
            'class': 'ClassD',
            'total_hours': 20,
            'lecture_duration': 2
        },
        {
            'id': 'D4',
            'teacher': 'T10',
            'class': 'ClassD',
            'total_hours': 36,
            'lecture_duration': 1
        },
        {
            'id': 'D5',
            'teacher': 'T11',
            'class': 'ClassD',
            'total_hours': 30,
            'lecture_duration': 3
        },
        {
            'id': 'D6',
            'teacher': 'T12',
            'class': 'ClassD',
            'total_hours': 24,
            'lecture_duration': 1
        },

        # ---------- Class E (6 courses) ----------
        {
            'id': 'E1',
            'teacher': 'T1',
            'class': 'ClassE',
            'total_hours': 26,
            'lecture_duration': 3
        },
        {
            'id': 'E2',
            'teacher': 'T2',
            'class': 'ClassE',
            'total_hours': 34,
            'lecture_duration': 2
        },
        {
            'id': 'E3',
            'teacher': 'T3',
            'class': 'ClassE',
            'total_hours': 30,
            'lecture_duration': 1
        },
        {
            'id': 'E4',
            'teacher': 'T4',
            'class': 'ClassE',
            'total_hours': 40,
            'lecture_duration': 3
        },
        {
            'id': 'E5',
            'teacher': 'T5',
            'class': 'ClassE',
            'total_hours': 24,
            'lecture_duration': 2
        },
        {
            'id': 'E6',
            'teacher': 'T6',
            'class': 'ClassE',
            'total_hours': 36,
            'lecture_duration': 1
        },

        # ---------- Class F (6 courses) ----------
        {
            'id': 'F1',
            'teacher': 'T7',
            'class': 'ClassF',
            'total_hours': 32,
            'lecture_duration': 3
        },
        {
            'id': 'F2',
            'teacher': 'T8',
            'class': 'ClassF',
            'total_hours': 30,
            'lecture_duration': 2
        },
        {
            'id': 'F3',
            'teacher': 'T9',
            'class': 'ClassF',
            'total_hours': 26,
            'lecture_duration': 1
        },
        {
            'id': 'F4',
            'teacher': 'T10',
            'class': 'ClassF',
            'total_hours': 34,
            'lecture_duration': 2
        },
        {
            'id': 'F5',
            'teacher': 'T11',
            'class': 'ClassF',
            'total_hours': 28,
            'lecture_duration': 1
        },
        {
            'id': 'F6',
            'teacher': 'T12',
            'class': 'ClassF',
            'total_hours': 20,
            'lecture_duration': 2
        },
    ]
    
    timetable = generate_timetable(
        courses_data,
        weeks=12,
        days_per_week=5,
        hours_per_day=8
    )

    if timetable is None:
        print("No feasible solution found.")
    else:
        for course in timetable:
            print("Course:", course['course_id'])
            print("  Teacher:", course['teacher'])
            print("  Class:", course['class'])
            print("  Lectures (dayStart, startSlot, endSlot, dayEnd):")
            for lec in course['lectures']:
                print("    ", lec)
            print()
    
    timetable_to_csv(timetable, days_per_week=5, hours_per_day=8, output_file="schedule.csv")
    print("CSV schedule written to schedule.csv")
    
    # After generating 'timetable'...
    export_csv_by_teacher(timetable, days_per_week=5, hours_per_day=8, output_dir='output_teachers')
    export_csv_by_class(timetable, days_per_week=5, hours_per_day=8, output_dir='output_classes')
    print("individual CSVs generated")



