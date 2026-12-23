# Script Name: pe_config_utils.R
# Author: Kurt Hu (kuhu@mcw.edu)
# Date: 2026-12-18
# Description: Paths, study constants and palette for the PocketEcho MIMIC A4C validation.
#
# Assumes load_libraries.R has been sourced by the calling script

#' Build the analysis configuration from environment variables.
#'
#' Paths default to folders beside the repository so no credentialed data enters it.
#' PE_FILELIST: MIMIC FileList.csv. PE_NATIVE / PE_CAMERA: run-app.mjs JSONL outputs.
#' PE_OUTPUT: output folder, kept outside the repository.
#'
#' @return Named list of paths and constants.
build_analysis_config <- function() {
  env <- function(key, default) {
    value <- Sys.getenv(key, "")
    if (nzchar(value)) value else default
  }
  out <- env("PE_OUTPUT", here::here("..", "pe-validation-output"))
  list(
    filelist = env("PE_FILELIST", here::here("..", "mimic-a4c", "FileList.csv")),
    native = env("PE_NATIVE", file.path(out, "native.jsonl")),
    camera = env("PE_CAMERA", file.path(out, "camera.jsonl")),
    subset = env("PE_SUBSET", file.path(out, "camera_subset.txt")),
    output_dir = out,
    figure_dir = file.path(out, "figures"),
    table_dir = file.path(out, "tables"),
    model_dir = file.path(out, "models"),
    seed = 20261218L,
    n_boot = 2000L,
    camera_n = 200L,
    ef_cutoffs = c(40, 50),
    # EF outside this range counts as no EF (added after the pilot returned one).
    valid_ef = c(0, 100),
    large_error = 10
  )
}

#' Create the output folders.
#'
#' @param config List from build_analysis_config().
#' @return Invisibly the config.
initialize_output_dirs <- function(config) {
  for (d in c(config$output_dir, config$figure_dir, config$table_dir, config$model_dir)) {
    dir.create(d, recursive = TRUE, showWarnings = FALSE)
  }
  invisible(config)
}

#' House palette: reference blue, PocketEcho red, neutral gray.
#'
#' @return Named character vector of hex colors.
pe_palette <- function() {
  c(reference = "#2E86C1", app = "#E74C3C", neutral = "#4A4A4A",
    green = "#1E8449", yellow = "#D68910", red = "#C0392B")
}
