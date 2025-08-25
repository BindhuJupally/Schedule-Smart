import DataGrid from "react-data-grid";

const DataSheet = ({
  columns,
  rows,
  onRowsChange,
  onColumnResize,
  rowKeyGetter,
  defaultColumnOptions,
  style,
}) => {
  return (
    <DataGrid
      className="rdg-light"
      columns={columns}
      rows={rows}
      onRowsChange={onRowsChange}
      onColumnResize={onColumnResize}
      rowKeyGetter={rowKeyGetter}
      defaultColumnOptions={{
        resizable: true,
        editable: true,
        sortable: true,
        ...defaultColumnOptions,
      }}
      style={{ height: "100%", ...style }}
    />
  );
};

export default DataSheet;
