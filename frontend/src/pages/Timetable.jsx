import { DownloadRounded } from "@mui/icons-material";
import {
  Box,
  CircularProgress,
  Grid2,
  IconButton,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const downloadCsv = (csvData, fileName = "schedule.csv") => {
  const blob = new Blob([csvData], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

const TimeTablePage = () => {
  const navigate = useNavigate();

  const [data, setData] = useState(null);

  useEffect(() => {
    const timetableData = window.localStorage.getItem("timetable");

    if (timetableData) {
      setData(JSON.parse(timetableData));
    } else navigate("/");
  }, []);

  const timetableToCsv = (timetable, daysPerWeek, hoursPerDay) => {
    // 1) Build grid: [day][hour] -> array of courses
    const grid = Array.from({ length: daysPerWeek }, () =>
      Array.from({ length: hoursPerDay }, () => [])
    );

    // 2) Fill the grid
    timetable.forEach((course) => {
      const cid = course.course_id;
      course.lectures.forEach(([dayStart, startSlot, endSlot]) => {
        const hourOfDay = startSlot % hoursPerDay;
        const duration = endSlot - startSlot;
        for (let h = hourOfDay; h < hourOfDay + duration; h++) {
          grid[dayStart][h].push(cid);
        }
      });
    });

    // 3) Build CSV
    // Header row
    let csv =
      "Day\\Hour," +
      [...Array(hoursPerDay).keys()].map((h) => `Hour ${h}`).join(",") +
      "\n";

    // Rows for each day
    for (let d = 0; d < daysPerWeek; d++) {
      const row = [`Day ${d}`];
      for (let h = 0; h < hoursPerDay; h++) {
        row.push(grid[d][h].join("; "));
      }
      csv += row.join(",") + "\n";
    }

    return csv;
  };

  const generateTeacherCSVs = (timetable, daysPerWeek, hoursPerDay) => {
    // 1) Gather teacher IDs from the timetable
    const teacherIds = new Set(timetable.map((entry) => entry.teacher));

    // 2) Build a structure for each teacher: [day][hour] -> list of (course_id, class_id)
    const teacherGrids = {};
    teacherIds.forEach((tId) => {
      teacherGrids[tId] = Array.from({ length: daysPerWeek }, () =>
        Array.from({ length: hoursPerDay }, () => [])
      );
    });

    // 3) Fill the grids
    timetable.forEach((entry) => {
      const { teacher, course_id, class: classId, lectures } = entry;
      lectures.forEach(([day_s, start_slot, end_slot]) => {
        const hourOfDay = start_slot % hoursPerDay;
        const duration = end_slot - start_slot;
        for (let h = hourOfDay; h < hourOfDay + duration; h++) {
          teacherGrids[teacher][day_s][h].push(`${course_id}(${classId})`);
        }
      });
    });

    // 4) Generate CSV strings for each teacher
    const csvDataByTeacher = {};
    teacherIds.forEach((tId) => {
      let csvContent = [];

      // Header row
      const header = [
        "Day\\Hour",
        ...Array.from({ length: hoursPerDay }, (_, h) => `Hour ${h}`),
      ];
      csvContent.push(header.join(","));

      // Each day -> one row
      for (let d = 0; d < daysPerWeek; d++) {
        let rowData = [`Day ${d}`];
        for (let h = 0; h < hoursPerDay; h++) {
          rowData.push(teacherGrids[tId][d][h].join("; "));
        }
        csvContent.push(rowData.join(","));
      }

      // Store CSV string
      csvDataByTeacher[tId] = csvContent.join("\n");
    });

    return csvDataByTeacher;
  };

  const generateClassCSVs = (timetable, daysPerWeek, hoursPerDay) => {
    // 1) Gather class IDs
    const classIds = new Set(timetable.map((entry) => entry.class));

    // 2) Build a structure for each class: [day][hour] -> list of (course_id, teacher_id)
    const classGrids = {};
    classIds.forEach((classId) => {
      classGrids[classId] = Array.from({ length: daysPerWeek }, () =>
        Array.from({ length: hoursPerDay }, () => [])
      );
    });

    // 3) Fill the grids
    timetable.forEach((entry) => {
      const { class: classId, course_id, teacher, lectures } = entry;
      lectures.forEach(([day_s, start_slot, end_slot]) => {
        const hourOfDay = start_slot % hoursPerDay;
        const duration = end_slot - start_slot;
        for (let h = hourOfDay; h < hourOfDay + duration; h++) {
          classGrids[classId][day_s][h].push(`${course_id}(${teacher})`);
        }
      });
    });

    // 4) Generate CSV strings for each class
    const csvDataByClass = {};
    classIds.forEach((classId) => {
      let csvContent = [];

      // Header row
      const header = [
        "Day\\Hour",
        ...Array.from({ length: hoursPerDay }, (_, h) => `Hour ${h}`),
      ];
      csvContent.push(header.join(","));

      // Each day -> one row
      for (let d = 0; d < daysPerWeek; d++) {
        let rowData = [`Day ${d}`];
        for (let h = 0; h < hoursPerDay; h++) {
          rowData.push(classGrids[classId][d][h].join("; "));
        }
        csvContent.push(rowData.join(","));
      }

      // Store CSV string
      csvDataByClass[classId] = csvContent.join("\n");
    });

    return csvDataByClass;
  };

  console.log({ data });

  if (data === null) {
    return (
      <Box
        sx={{
          width: "100vw",
          height: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  const grandTimetable = timetableToCsv(
    data.data,
    data.daysPerWeek,
    data.hoursPerDay
  );

  const teacherTimetables = generateTeacherCSVs(
    data.data,
    data.daysPerWeek,
    data.hoursPerDay
  );

  const classTimetables = generateClassCSVs(
    data.data,
    data.daysPerWeek,
    data.hoursPerDay
  );

  console.log({ grandTimetable, teacherTimetables, classTimetables });

  return (
    <Box
      sx={{
        height: "100vh",
        width: "100vw",
        overflow: "auto",
        padding: "2rem",
        boxSizing: "border-box",
      }}
    >
      <Typography variant="h4">Download your timetables from here</Typography>

      <Box sx={{ mt: 5 }}>
        <Box sx={{ display: "flex", alignItems: "center" }}>
          <Typography>Grand Timetable</Typography>
          <IconButton
            onClick={() => downloadCsv(grandTimetable, "grandTimetable.csv")}
          >
            <DownloadRounded />
          </IconButton>
        </Box>
      </Box>

      <Grid2 container spacing={2} sx={{ width: "100%" }}>
        <Grid2 size={{ xs: 12, md: 6 }}>
          <Typography align="left" sx={{ fontWeight: "500", mt: 5, mb: 2 }}>
            Download Class-wise time tables here
          </Typography>
          <Box>
            {Object.keys(classTimetables)
              .sort()
              .map((className) => {
                return (
                  <Box sx={{ display: "flex", alignItems: "center" }}>
                    <Typography>{className}</Typography>
                    <IconButton
                      onClick={() =>
                        downloadCsv(
                          classTimetables[className],
                          `${className}.csv`
                        )
                      }
                    >
                      <DownloadRounded />
                    </IconButton>
                  </Box>
                );
              })}
          </Box>
        </Grid2>

        <Grid2 size={{ xs: 12, md: 6 }}>
          <Typography align="left" sx={{ fontWeight: "500", mt: 5, mb: 2 }}>
            Download Teacher-wise time tables here
          </Typography>
          <Box>
            {Object.keys(teacherTimetables)
              .sort()
              .map((teacherName) => {
                return (
                  <Box sx={{ display: "flex", alignItems: "center" }}>
                    <Typography>{teacherName}</Typography>
                    <IconButton
                      onClick={() =>
                        downloadCsv(
                          teacherTimetables[teacherName],
                          `${teacherName}.csv`
                        )
                      }
                    >
                      <DownloadRounded />
                    </IconButton>
                  </Box>
                );
              })}
          </Box>
        </Grid2>
      </Grid2>
    </Box>
  );
};

export default TimeTablePage;
