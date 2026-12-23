# Script Name: make_pe_figures_tables.R
# Author: Kurt Hu (kuhu@mcw.edu)
# Date: 2026-12-18
# Description: Figures and Word tables from the metrics written by run_pe_validation.R.
#
# Sourced by run_all.R (step 2).

source(here::here("validation", "R", "load_libraries.R"))
load_project_libraries()
for (f in c("pe_config_utils.R", "pe_data_utils.R", "pe_plot_utils.R", "pe_table_utils.R")) {
  source(here::here("validation", "R", f))
}

if (identical(environment(), globalenv()) && !interactive()) {
  config <- initialize_output_dirs(build_analysis_config())
  read <- function(name) readr::read_csv(file.path(config$model_dir, name), show_col_types = FALSE)
  native <- read("native_clip_level.csv") |>
    dplyr::mutate(grade = factor(grade, levels = c("green", "yellow", "red", "none")))
  primary <- one_clip_per_patient(native, config$seed)

  fig1 <- (plot_scatter(primary, "app_ef", "ref_ef", "PocketEcho vs A4C reference") |
             plot_bland_altman(primary, "app_ef", "ref_ef", "Bland-Altman, native clips")) +
    patchwork::plot_annotation(tag_levels = "a")
  save_plot(fig1, file.path(config$figure_dir, "figure1_native_agreement.png"), 10, 4.8)
  save_plot(plot_error_by_grade(primary), file.path(config$figure_dir, "figure2_error_by_grade.png"), 5, 4.5)

  doc <- officer::read_docx()
  doc <- flextable::body_add_flextable(doc, pe_flextable(format_agreement(read("native_agreement.csv")),
    "Table 1. Agreement of PocketEcho raw LV EF with MIMIC reference EF. Estimates with 95% patient-cluster bootstrap CIs. Difference is app minus reference."))
  doc <- officer::body_add_par(doc, "")
  cls <- read("native_classification.csv") |> dplyr::mutate(dplyr::across(where(is.double), ~ round(.x, 3)))
  doc <- flextable::body_add_flextable(doc, pe_flextable(cls,
    "Table 2. Detection of reduced reference EF using the same cutoff on PocketEcho EF, one clip per patient."))
  doc <- officer::body_add_par(doc, "")
  doc <- flextable::body_add_flextable(doc, pe_flextable(read("native_yield.csv"),
    "Table 3. Analysis yield and quality grades. Harness errors and clips without EF remain in the denominator."))

  if (file.exists(file.path(config$model_dir, "camera_vs_native_clip_level.csv"))) {
    paired <- read("camera_vs_native_clip_level.csv")
    fig3 <- (plot_bland_altman(paired, "camera_ef", "native_ef", "Camera vs native, same clips") |
               plot_bland_altman(paired, "camera_ef", "ref_ef", "Camera vs reference")) +
      patchwork::plot_annotation(tag_levels = "a")
    save_plot(fig3, file.path(config$figure_dir, "figure3_camera.png"), 10, 4.8)
    doc <- officer::body_add_par(doc, "")
    doc <- flextable::body_add_flextable(doc, pe_flextable(format_agreement(read("camera_vs_native_agreement.csv")),
      "Table 4. Camera arm: the same clips filmed from a monitor with an iPhone, compared with native analysis and the reference."))
  }
  print(doc, target = file.path(config$table_dir, "pe_validation_tables.docx"))
  message("Figures and tables written to ", config$output_dir)
}
