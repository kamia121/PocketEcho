# Script Name: select_camera_subset.R
# Author: Kurt Hu (kuhu@mcw.edu)
# Date: 2026-12-18
# Description: Write the camera-arm playback list before any app result is seen.
#
# Sourced by run_all.R (step 0). Uses labels only.

source(here::here("validation", "R", "load_libraries.R"))
load_project_libraries()
for (f in c("pe_config_utils.R", "pe_data_utils.R")) source(here::here("validation", "R", f))

#' Write the camera subset list for playback.mjs.
#'
#' @param config List from build_analysis_config().
#' @param converted Clip IDs that converted to video (manifest.jsonl), or NULL for all.
#' @return Invisibly the selected tibble.
write_camera_subset <- function(config, converted = NULL) {
  reference <- read_reference(config$filelist)
  if (!is.null(converted)) reference <- dplyr::filter(reference, clip %in% converted)
  picked <- select_camera_subset(reference, config$camera_n, config$seed)
  readr::write_lines(picked$clip, config$subset)
  readr::write_csv(picked, sub("\\.txt$", ".csv", config$subset))
  message(sprintf("Camera subset: %d clips (%s) -> %s", nrow(picked),
                  paste(names(table(picked$stratum)), table(picked$stratum), sep = ": ", collapse = ", "),
                  config$subset))
  invisible(picked)
}

if (identical(environment(), globalenv()) && !interactive()) {
  config <- initialize_output_dirs(build_analysis_config())
  manifest <- Sys.getenv("PE_MANIFEST", "")
  converted <- if (nzchar(manifest)) read_manifest_ids(manifest) else NULL
  write_camera_subset(config, converted)
}
