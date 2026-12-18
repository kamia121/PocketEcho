# Script Name: run_pe_validation.R
# Author: Kurt Hu (kuhu@mcw.edu)
# Date: 2026-12-18
# Description: Agreement of PocketEcho raw LV EF with MIMIC single-plane A4C EF, native and camera arms.
#
# Sourced by run_all.R (step 1). Writes CSVs to <output>/models.

source(here::here("validation", "R", "load_libraries.R"))
load_project_libraries()
for (f in c("pe_config_utils.R", "pe_data_utils.R", "pe_metrics_utils.R")) {
  source(here::here("validation", "R", f))
}

#' Run every metric for one acquisition arm and write the CSVs.
#'
#' @param joined Tibble from join_results() for one arm.
#' @param arm Arm label used in file names.
#' @param config List from build_analysis_config().
#' @return Invisibly a list of result tibbles.
analyse_arm <- function(joined, arm, config) {
  primary <- one_clip_per_patient(joined, config$seed)
  scored <- dplyr::filter(primary, has_ef)
  out <- list(
    yield = dplyr::bind_rows(
      dplyr::mutate(yield_table(primary), sample = "one clip per patient"),
      dplyr::mutate(yield_table(joined), sample = "all clips")
    ),
    agreement = dplyr::bind_rows(
      dplyr::mutate(agreement_table(scored, "app_ef", "ref_ef", config$n_boot, config$seed),
                    reference = "A4C", sample = "one clip per patient"),
      dplyr::mutate(agreement_table(dplyr::filter(joined, has_ef), "app_ef", "ref_ef", config$n_boot, config$seed),
                    reference = "A4C", sample = "all clips, patient bootstrap"),
      dplyr::mutate(agreement_table(scored, "app_ef", "ref_ef_bp", config$n_boot, config$seed),
                    reference = "biplane", sample = "one clip per patient")
    ),
    mixed_loa = mixed_loa(dplyr::filter(joined, has_ef)),
    classification = classification_table(scored, config$ef_cutoffs),
    screened = agreement_table(dplyr::filter(scored, is.finite(screened_ef)), "screened_ef", "ref_ef",
                               config$n_boot, config$seed)
  )
  flags <- flag_performance(scored, config$large_error)
  out$by_grade <- flags$by_grade
  out$red_flag <- flags$red_flag
  for (name in names(out)) {
    readr::write_csv(out[[name]], file.path(config$model_dir, sprintf("%s_%s.csv", arm, name)))
  }
  readr::write_csv(joined, file.path(config$model_dir, sprintf("%s_clip_level.csv", arm)))
  invisible(out)
}

#' Paired camera versus native comparison on the same clips.
#'
#' @param native Joined tibble, native arm.
#' @param camera Joined tibble, camera arm.
#' @param config List from build_analysis_config().
#' @return Invisibly the paired tibble.
analyse_camera_vs_native <- function(native, camera, config) {
  paired <- dplyr::inner_join(
    dplyr::select(native, clip, patient_id, ref_ef, native_ef = app_ef, native_grade = grade),
    dplyr::select(camera, clip, camera_ef = app_ef, camera_grade = grade),
    by = "clip"
  )
  both <- dplyr::filter(paired, is.finite(native_ef), is.finite(camera_ef))
  readr::write_csv(paired, file.path(config$model_dir, "camera_vs_native_clip_level.csv"))
  readr::write_csv(
    dplyr::bind_rows(
      dplyr::mutate(agreement_table(both, "camera_ef", "native_ef", config$n_boot, config$seed), comparison = "camera vs native"),
      dplyr::mutate(agreement_table(both, "camera_ef", "ref_ef", config$n_boot, config$seed), comparison = "camera vs reference"),
      dplyr::mutate(agreement_table(both, "native_ef", "ref_ef", config$n_boot, config$seed), comparison = "native vs reference, same clips")
    ),
    file.path(config$model_dir, "camera_vs_native_agreement.csv")
  )
  readr::write_csv(dplyr::count(paired, native_grade, camera_grade),
                   file.path(config$model_dir, "camera_vs_native_grades.csv"))
  invisible(paired)
}

if (identical(environment(), globalenv()) && !interactive()) {
  config <- initialize_output_dirs(build_analysis_config())
  reference <- read_reference(config$filelist)
  native <- join_results(reference, read_app_results(config$native, "native"), config$valid_ef)
  analyse_arm(native, "native", config)
  if (file.exists(config$camera)) {
    camera <- join_results(reference, read_app_results(config$camera, "camera"), config$valid_ef)
    analyse_arm(camera, "camera", config)
    analyse_camera_vs_native(native, camera, config)
  }
  message("Metrics written to ", config$model_dir)
}
