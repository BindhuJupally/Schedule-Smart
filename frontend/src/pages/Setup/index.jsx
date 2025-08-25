import { useEffect, useRef, useState } from "react";
import {
  Box,
  CircularProgress,
  SpeedDial,
  SpeedDialAction,
  SpeedDialIcon,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
  TextField,
} from "@mui/material";
import {
  UploadFile,
  Download,
  TableChartRounded,
  ReplayRounded,
} from "@mui/icons-material";
import { textEditor } from "react-data-grid";
import "react-data-grid/lib/styles.css";
import DataSheet from "./DataSheet";

import DataEditor from "./DataEditor";

import defaultData from "./defaultData";

import * as XLSX from "xlsx";
import axios from "axios";
import { useNavigate } from "react-router-dom";

function TimeTableCreateDialog({ open, setOpen, onConfirm }) {
  const [weeks, setWeeks] = useState(12);
  const [daysPerWeek, setDaysPerWeek] = useState(5);
  const [hoursPerDay, setHoursPerDay] = useState(6);

  const handleConfirm = () => {
    onConfirm({ weeks, daysPerWeek, hoursPerDay });
    setOpen(false);
  };

  return (
    <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth>
      <DialogTitle>Confirm Timetable Settings</DialogTitle>
      <DialogContent>
        <DialogContentText>
          Please set and confirm the following before generating the timetable
        </DialogContentText>

        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mt: 5 }}>
          <TextField
            label="Number of Weeks"
            type="number"
            value={weeks}
            onChange={(e) => setWeeks(Number(e.target.value))}
            inputProps={{ min: 1 }}
            fullWidth
          />

          <TextField
            label="Number of Days per Week"
            type="number"
            value={daysPerWeek}
            onChange={(e) => setDaysPerWeek(Number(e.target.value))}
            inputProps={{ min: 1, max: 7 }}
            fullWidth
          />

          <TextField
            label="Number of Hours per Day"
            type="number"
            value={hoursPerDay}
            onChange={(e) => setHoursPerDay(Number(e.target.value))}
            inputProps={{ min: 1, max: 23 }}
            fullWidth
          />
        </Box>
      </DialogContent>

      <DialogActions>
        <Button
          onClick={() => setOpen(false)}
          color="error"
          sx={{ textTransform: "none" }}
        >
          Cancel
        </Button>
        <Button
          onClick={handleConfirm}
          variant="contained"
          color="primary"
          autoFocus
          sx={{ textTransform: "none" }}
        >
          Continue
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function SuccessDialog({ open, setOpen }) {
  const navigate = useNavigate();

  useEffect(() => {
    if (open) {
      setTimeout(() => {
        navigate("/timetable");
      }, 2000);
    }
  }, [open]);

  return (
    <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth>
      <DialogTitle>Your Timetables are generated</DialogTitle>
      <DialogContent>
        <DialogContentText>You can view and download them</DialogContentText>
        <DialogContentText>Taking you there...</DialogContentText>
      </DialogContent>
    </Dialog>
  );
}

function FailureDialog({ open, setOpen }) {
  return (
    <Dialog open={open} onClose={() => setOpen(false)} maxWidth="xs" fullWidth>
      <DialogTitle>Failed to Generate Timetable</DialogTitle>
      <DialogContent>
        <DialogContentText>
          It is not possible to generate non overlapping schedule for the input
          provided.
        </DialogContentText>
      </DialogContent>
    </Dialog>
  );
}

function SetupPage() {
  const [data, setData] = useState(null);

  const [open, setOpen] = useState(false);
  const [successDialogOpen, setSuccessDialogOpen] = useState(false);
  const [failureDialogOpen, setFailureDialogOpen] = useState(false);

  const fileInput = useRef(null);

  useEffect(() => {
    const localData = window.localStorage.getItem("setup");

    if (localData) {
      setData(JSON.parse(localData));
      return;
    }

    setData(defaultData);
  }, []);

  useEffect(() => {
    if (data != null) {
      window.localStorage.setItem("setup", JSON.stringify(data));
    }
  }, [data]);

  const formatXLSXData = (data) => {
    const formattedData = [];
    for (let sheet of data) {
      const keys = Object.keys(sheet);
      if (keys.length == 0) continue;
      const sheetName = keys[0];

      const sheetData = [];
      for (let row of sheet[sheetName]) {
        if (row.length == 0) continue;
        sheetData.push(row);
      }

      formattedData.push({ [sheetName]: sheetData });
    }

    return formattedData;
  };

  const triggerFileUpload = () => {
    if (fileInput.current) {
      fileInput.current.click();
    }
  };

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    console.log({ file });
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const fileData = [];

      const binaryString = e.target.result;
      const workbook = XLSX.read(binaryString, { type: "binary" });
      console.log({ workbook });
      const sheets = workbook.SheetNames;
      for (let sheet of sheets) {
        const worksheet = workbook.Sheets[sheet];
        const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

        fileData.push({ [sheet]: data });
      }

      console.log({ fileData });

      const formattedData = formatXLSXData(fileData);

      console.log({ formattedData });

      setData(formattedData);
    };
    reader.readAsBinaryString(file);
  };

  const handleOpenDialog = () => {
    setOpen(true);
  };

  const handleReset = () => {
    const confirm = window.confirm("Are you sure want to reset?");
    if (confirm) {
      setData(defaultData);
    }
  };

  const downloadSample = () => {
    // 1. Create a new workbook
    const workbook = XLSX.utils.book_new();

    // 2. For each object, grab sheet name + data, and convert to a worksheet
    data.forEach((sheetObject) => {
      // The object has a single key like "Classes" or "Teachers"
      const sheetName = Object.keys(sheetObject)[0];
      const sheetData = sheetObject[sheetName]; // array of arrays (AOA)

      // Convert AOA to a worksheet
      const worksheet = XLSX.utils.aoa_to_sheet(sheetData);

      // Append worksheet to workbook
      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    });

    // 3. Convert workbook to a binary array (so we can create a Blob)
    const workbookBinary = XLSX.write(workbook, {
      bookType: "xlsx",
      type: "array",
    });

    // 4. Create a Blob from the array buffer
    const blob = new Blob([workbookBinary], {
      type: "application/octet-stream",
    });

    // 5. Trigger a download using an <a> element
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "example.xlsx");
    document.body.appendChild(link);
    link.click();
    // Cleanup
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const formatRequest = (data) => {
    const mainData = Object.values(data[2])[0].slice(1);

    const formattedData = mainData.map((row) => ({
      id: row[0],
      teacher: row[2],
      class: row[1],
      total_hours: row[4],
      lecture_duration: row[5],
    }));

    return formattedData;
  };

  const handleConfirm = ({ weeks, daysPerWeek, hoursPerDay }) => {
    const formattedData = formatRequest(data);

    const requestData = {
      weeks,
      days_per_week: daysPerWeek,
      hours_per_day: hoursPerDay,
      data: formattedData,
    };
    console.log({ requestData });

    axios
      .post("http://localhost:8000/timetable", requestData)
      .then((res) => {
        console.log({ res });
        if (res.data.result === null) {
          throw new Error("Cannot create Timetable");
        }
        window.localStorage.setItem(
          "timetable",
          JSON.stringify({
            data: res.data.result,
            weeks,
            daysPerWeek,
            hoursPerDay,
          })
        );

        setSuccessDialogOpen(true);
      })
      .catch((err) => {
        console.error({ err });
        setFailureDialogOpen(true);
      });
  };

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
        {/* <Box sx={{ height: "2rem" }}></Box> */}

        {/* <Typography> Loading data </Typography> */}
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <DataEditor data={data} updateData={(newData) => setData(newData)} />

      {/* Hidden File Uploader */}
      <input
        type="file"
        accept=".xlsx, .xls"
        onChange={handleFileUpload}
        ref={fileInput}
        style={{ display: "none" }}
      />

      {/* Create TimeTable Dialog */}
      <TimeTableCreateDialog
        open={open}
        setOpen={(openState) => setOpen(openState)}
        onConfirm={handleConfirm}
      />

      {/* Creation Success Dialog */}
      <SuccessDialog
        open={successDialogOpen}
        setOpen={(openState) => setSuccessDialogOpen(openState)}
      />

      {/* Creation Failed Dialog */}
      <FailureDialog
        open={failureDialogOpen}
        setOpen={(openState) => setFailureDialogOpen(openState)}
      />

      {/* Just keep Download & Upload, no Add FAB */}
      <SpeedDial
        ariaLabel="SpeedDial for actions"
        icon={<SpeedDialIcon />}
        sx={{
          position: "fixed",
          bottom: 20,
          right: 20,
          display: "flex",
          gap: 2,
        }}
      >
        <SpeedDialAction
          icon={<Download />}
          tooltipTitle="Download as XLSX"
          aria-label="download"
          onClick={downloadSample}
        />

        <SpeedDialAction
          color="primary"
          icon={<UploadFile />}
          tooltipTitle="Upload"
          aria-label="file upload"
          onClick={triggerFileUpload}
        />

        <SpeedDialAction
          color="primary"
          icon={<TableChartRounded />}
          tooltipTitle="Create Timetable"
          aria-label="proceed"
          onClick={handleOpenDialog}
        />

        <SpeedDialAction
          color="primary"
          icon={<ReplayRounded />}
          tooltipTitle="Reset"
          aria-label="proceed"
          onClick={handleReset}
        />
      </SpeedDial>
    </Box>
  );
}

export default SetupPage;
