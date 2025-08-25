import { Box, Tab, Tabs } from "@mui/material";
import DataSheet from "./DataSheet";
import { act, useEffect, useState } from "react";
import generateId from "./generateId";
import { textEditor } from "react-data-grid";

const dataIsSame = (dataA, dataB) => {
  if (!dataA || !dataB) return true;

  const vals1 = Object.values(dataA)[0];
  const vals2 = Object.values(dataB)[0];

  if (vals1.length !== vals2.length) return false;

  const length = vals1.length;
  for (let i = 0; i < length; i++) {
    const equal = vals1[i].every((el, ind) => el === vals2[i][ind]);

    if (!equal) return false;
  }

  return true;
};

const reconstructData = (rows, columns, sheetIndex, data) => {
  const sheetName = Object.keys(data[sheetIndex])[0];

  const updatedSheet = [];
  const cols = columns.map((col) => col.key);

  updatedSheet.push(cols);
  rows.forEach((row) => {
    const rowData = [];
    for (const col of cols) rowData.push(row[col]);
    updatedSheet.push(rowData);
  });

  const dataHasChanged = !dataIsSame(data[sheetIndex], {
    [sheetName]: updatedSheet,
  });

  if (!dataHasChanged) return null;

  data[sheetIndex] = { [sheetName]: updatedSheet };
  return JSON.parse(JSON.stringify(data));
};

const DataEditor = ({ data, updateData }) => {
  const [activeTab, setActiveTab] = useState(0);

  const [rows, setRows] = useState([]);
  const [columns, setColumns] = useState([]);

  const handleTabChange = (event, newValue) => {
    setActiveTab(newValue);
  };

  useEffect(() => {
    let rData = [];
    let cData = [];

    if (data && activeTab < data.length) {
      const sheet = data[activeTab];
      const sheetName = Object.keys(sheet)[0];
      const rawRows = sheet[sheetName];

      const rowsData = rawRows.map((row, index) => {
        const colNames = rawRows[0];

        if (cData.length === 0) {
          for (let col of colNames) {
            cData.push({
              key: col,
              name: col,
              resizable: true,
              editable: true,
              width: 100,
              renderEditCell: textEditor,
            });
          }
        }

        let rowData = {};
        for (let ind in colNames) {
          rowData = { ...rowData, [colNames[ind]]: row[ind] };
        }

        return { ...rowData, _id: generateId() };
      });

      rowsData.shift();
      rData = rowsData;
    }

    setRows(rData);
    setColumns(cData);
  }, [data, activeTab]);

  useEffect(() => {
    if (rows.length > 0) {
      //   console.log({ rows, columns, data });
      const updatedData = reconstructData(rows, columns, activeTab, data);

      if (updatedData) {
        updateData(updatedData);
      }
    }
  }, [rows, columns]);

  const rowKeyGetter = (row) => {
    return row._id;
  };

  const handleRowsChange = (newRows) => {
    const lastRow = newRows[newRows.length - 1];
    const isPlaceholder = lastRow._id?.startsWith("placeholder");

    // If user typed something into the placeholder row,
    // create a new placeholder row
    if (isPlaceholder && (lastRow.name || lastRow.code)) {
      newRows.push({
        _id: `placeholder-${Date.now()}`,
        id: newRows.length + 1,
        name: "",
        code: "",
      });
    }
    setRows(newRows);
  };

  const onColumnResize = (idx, width) => {
    setColumns((prev) => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], width };
      return updated;
    });
  };

  const sheets = data.map((sheet) => Object.keys(sheet)[0]);
  //   console.log({ sheets, rows, columns, activeTab });

  return (
    <>
      <Box sx={{ height: "calc(100% - 2rem)", width: "100%" }}>
        <DataSheet
          className="rdg-light"
          columns={columns}
          rows={rows}
          onRowsChange={handleRowsChange}
          onColumnResize={onColumnResize}
          rowKeyGetter={rowKeyGetter}
          defaultColumnOptions={{
            resizable: true,
            editable: true,
            sortable: true,
          }}
        />
      </Box>

      <Tabs
        value={activeTab}
        onChange={handleTabChange}
        sx={{
          backgroundColor: "transparent",
          height: "2rem",
          // Thin border below tabs container:
          //   ".MuiTabs-flexContainer": {
          //     borderBottom: "1px solid #ccc",
          //   },
          // Override the indicator (underline) style:
          "& .MuiTabs-indicator": {
            display: "none",
          },
          // Make text black (or any color) for all tabs by default:
          color: "black",
          minHeight: "auto", // remove extra vertical padding
        }}
      >
        {sheets.map((sheetName) => (
          <Tab
            key={sheetName}
            label={sheetName}
            disableRipple
            sx={{
              textTransform: "none",
              minHeight: "auto",
              padding: "0.6rem 1rem",
              fontWeight: "normal",
              "&.Mui-selected": {
                background: "rgb(240, 240, 240)",
                color: "#1976d2",
              },
            }}
          />
        ))}
      </Tabs>
    </>
  );
};

export default DataEditor;
